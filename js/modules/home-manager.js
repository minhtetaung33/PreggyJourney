// ============================================================================
// NestKnot — Luminous Home & Household Studio (Single-File Edition)
// Exports: renderHomeManager, advanceByFrequency, openHomeStudioModal
// Vehicle Maintenance Merged • + New Board & Custom Lists • Drag-and-Drop
// 14 Backdrops • 16 Gradients • 8 Patterns • 2-Col Home Studio • Full CRUD
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../firebase.js";

import {
    state,
    saveUserPrefs,
    getProfileById,
    consumePendingDeepLink,
    highlightTargetElement,
    renderLocationLinkHtml,
    getTodayISO,
    formatDateShort,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    isAdultOrCaregiver
} from "../state.js";

import {
    evaluateCustomRules,
    syncLowStockToGrocery
} from "../rules-engine.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon,
    renderProductIcon,
    guessProductIcon
} from "../avatars.js";

import { resolveHomeManagerTrackers } from "../life-stage.js";

import {
    COLOR_SWATCHES,
    BOARD_BACKDROPS,
    CARD_COVER_PRESETS,
    CARD_COVER_PATTERNS,
    normalizeBackdropId,
    getBoardBackdropMeta,
    resolveCardCoverVisual,
    safeHref
} from "./work/work.js";

// ============================================================================
// CONSTANTS: ROOMS, FREQUENCIES, RECORD TYPES, BOARDS, LABELS & TEMPLATES
// ============================================================================

const HOME_ROOMS = [
    "Kitchen", "Living Room", "Master Bedroom", "Kids Room", "Bathroom",
    "Laundry Room", "Garage", "Yard / Patio", "Home Office", "Whole House"
];

const FREQUENCIES = [
    { id: "once",     label: "One-Time" },
    { id: "daily",    label: "Daily" },
    { id: "weekly",   label: "Weekly" },
    { id: "biweekly", label: "Every 2 Weeks" },
    { id: "monthly",  label: "Monthly" },
    { id: "seasonal", label: "Quarterly / Seasonal" },
    { id: "yearly",   label: "Yearly" }
];

const RECORD_TYPE_META = {
    chore:       { id: "chore",       label: "Chore / Cleaning",     short: "Chore",       icon: "🧹", defaultCover: "aurora_mint",     accent: "#14b8a6" },
    maintenance: { id: "maintenance", label: "Maintenance / Repair", short: "Maintenance", icon: "🔧", defaultCover: "peach_sorbet",    accent: "#f97316" },
    project:     { id: "project",     label: "Home Project",         short: "Project",     icon: "🏡", defaultCover: "ocean_prism",     accent: "#0ea5e9" },
    vehicle:     { id: "vehicle",     label: "Vehicle Maintenance",  short: "Vehicle",     icon: "🚗", defaultCover: "sakura_sunset",   accent: "#ec4899" },
    appliance:   { id: "appliance",   label: "Appliance / Warranty", short: "Appliance",   icon: "🔌", defaultCover: "cosmic_lavender", accent: "#8b5cf6" },
    inventory:   { id: "inventory",   label: "Home Inventory",       short: "Inventory",   icon: "📦", defaultCover: "matcha_latte",    accent: "#10b981" },
    utility:     { id: "utility",     label: "Utility Provider",     short: "Utility",     icon: "⚡", defaultCover: "golden_honey",    accent: "#f59e0b" },
    document:    { id: "document",    label: "Home Document",        short: "Document",    icon: "📄", defaultCover: "glacier_ice",     accent: "#38bdf8" }
};

const CHORE_BOARD_COLS = [
    { id: "overdue",  label: "Overdue",   icon: "🔥", light: "rgba(255, 241, 242, 0.78)", dark: "rgba(76, 20, 34, 0.56)",  accent: "#f43f5e" },
    { id: "today",    label: "Due Today", icon: "✨", light: "rgba(255, 247, 237, 0.78)", dark: "rgba(68, 36, 18, 0.56)",  accent: "#f97316" },
    { id: "upcoming", label: "Upcoming",  icon: "📅", light: "rgba(240, 249, 255, 0.78)", dark: "rgba(18, 38, 62, 0.56)",  accent: "#0ea5e9" },
    { id: "done",     label: "Completed", icon: "✓",  light: "rgba(236, 253, 245, 0.78)", dark: "rgba(14, 52, 42, 0.56)",  accent: "#10b981" }
];

const MAINT_BOARD_COLS = [
    { id: "planned",     label: "Planned",          icon: "📋", light: "rgba(241, 245, 249, 0.78)", dark: "rgba(22, 32, 52, 0.60)",  accent: "#6366f1" },
    { id: "in_progress", label: "In Progress",      icon: "🛠️", light: "rgba(255, 247, 237, 0.78)", dark: "rgba(66, 38, 18, 0.58)",  accent: "#f97316" },
    { id: "waiting",     label: "Waiting / Vendor", icon: "⏳", light: "rgba(245, 243, 255, 0.78)", dark: "rgba(44, 28, 72, 0.58)",  accent: "#8b5cf6" },
    { id: "done",        label: "Completed",        icon: "✓",  light: "rgba(236, 253, 245, 0.78)", dark: "rgba(14, 52, 42, 0.58)",  accent: "#10b981" }
];

const CUSTOM_LIST_PALETTE = [
    { light: "rgba(241, 245, 249, 0.78)", dark: "rgba(22, 32, 52, 0.60)",  accent: "#6366f1" },
    { light: "rgba(240, 249, 255, 0.78)", dark: "rgba(18, 38, 62, 0.58)",  accent: "#0ea5e9" },
    { light: "rgba(255, 247, 237, 0.78)", dark: "rgba(66, 38, 18, 0.58)",  accent: "#f97316" },
    { light: "rgba(245, 243, 255, 0.78)", dark: "rgba(44, 28, 72, 0.58)",  accent: "#8b5cf6" },
    { light: "rgba(236, 253, 245, 0.78)", dark: "rgba(14, 52, 42, 0.58)",  accent: "#10b981" },
    { light: "rgba(255, 241, 242, 0.78)", dark: "rgba(76, 20, 34, 0.56)",  accent: "#f43f5e" }
];

const BOARD_ICON_CHOICES = ["🏡", "🧹", "🔧", "🚗", "🌿", "✨", "🛠️", "📦", "🎨", "🫧", "🔑", "☀️"];

const DEFAULT_HOME_LABELS = [
    { id: "hm_lbl_urgent",   label: "URGENT",     color: "#f43f5e" },
    { id: "hm_lbl_diy",      label: "DIY",        color: "#0ea5e9" },
    { id: "hm_lbl_vendor",   label: "CONTRACTOR", color: "#8b5cf6" },
    { id: "hm_lbl_seasonal", label: "SEASONAL",   color: "#f59e0b" },
    { id: "hm_lbl_clean",    label: "DEEP CLEAN", color: "#14b8a6" },
    { id: "hm_lbl_vehicle",  label: "AUTO CARE",  color: "#ec4899" },
    { id: "hm_lbl_warranty", label: "WARRANTY",   color: "#10b981" }
];

const HOME_CHECKLIST_TEMPLATES = [
    {
        id: "vehicle_service",
        icon: "🚗",
        label: "Vehicle Service Check",
        items: [
            "Record current odometer mileage & service date",
            "Oil & filter change + top off fluids",
            "Check tire tread, pressure & rotate tires",
            "Inspect brakes, wipers & cabin air filter",
            "Snap receipt photo & set next due date"
        ]
    },
    {
        id: "deep_clean_kitchen",
        icon: "✨",
        label: "Deep Clean Kitchen",
        items: [
            "Clear & wipe down countertops and backsplash",
            "Clean stovetop, microwave & appliance fronts",
            "Sanitize sink, faucet & garbage disposal",
            "Sweep & mop kitchen floor",
            "Take out trash & replace liner"
        ]
    },
    {
        id: "seasonal_hvac",
        icon: "🌬️",
        label: "Seasonal HVAC & Safety",
        items: [
            "Check filter size & install fresh air filter",
            "Test smoke & carbon monoxide detector batteries",
            "Vacuum return vents & dryer lint trap/duct",
            "Inspect outdoor condenser & clear leaves"
        ]
    },
    {
        id: "room_remodel",
        icon: "🎨",
        label: "Room Paint / Upgrade",
        items: [
            "Measure room dimensions & calculate materials",
            "Order paint, primer, tape & drop cloths",
            "Patch wall holes, sand & wipe surfaces",
            "Apply primer + 2 finish coats",
            "Clean up tools & update room photo"
        ]
    },
    {
        id: "spring_yard",
        icon: "🌿",
        label: "Yard & Patio Refresh",
        items: [
            "Trim hedges, edge lawn & pull weeds",
            "Wash patio furniture & check shade cover",
            "Check sprinkler zones & hose connections",
            "Sweep walkways & bag green waste"
        ]
    },
    {
        id: "appliance_care",
        icon: "🔌",
        label: "Appliance Care Check",
        items: [
            "Clean condenser coils / lint screen / filter",
            "Inspect water supply hoses for drips",
            "Run manufacturer tub/drum clean cycle",
            "Verify receipt & warranty expiration photo"
        ]
    }
];

// --- Local Module UI State ---
const homeStore = {
    activeTab: "chores",         // 'chores' | 'maintenance' | 'appliances' | 'docs'
    activeChoreBoardId: "default",
    activeMaintBoardId: "default",
    assigneeFilter: "all",
    roomFilter: "all",
    labelFilter: "all",
    maintTypeFilter: "all",      // 'all' | 'maintenance' | 'project' | 'vehicle'
    searchTerm: "",
    choreViewMode: "board",      // 'board' | 'grid'
    maintViewMode: "board",      // 'board' | 'grid'
    cardDensity: "rich",         // 'rich' | 'compact'
    backdrop: "sunlit_studio",
    showAllTabs: false
};

// ============================================================================
// CUSTOM BOARDS STORAGE HELPERS (CHORES & MAINTENANCE/PROJECTS)
// ============================================================================

function getHomeBoardsStore() {
    const raw = state.userPrefs?.homeBoards;
    return {
        chores: Array.isArray(raw?.chores) ? raw.chores : [],
        maintenance: Array.isArray(raw?.maintenance) ? raw.maintenance : []
    };
}

function getBoardsForScope(scope) {
    const saved = getHomeBoardsStore()[scope] || [];
    const defaultBoard = scope === "chores"
        ? { id: "default", name: "Household Chores", icon: "🧹", isDefault: true, backdrop: "", lists: CHORE_BOARD_COLS }
        : { id: "default", name: "Maintenance & Projects", icon: "🔧", isDefault: true, backdrop: "", lists: MAINT_BOARD_COLS };

    const custom = saved
        .filter((b) => b && b.id && b.id !== "default" && String(b.name || "").trim())
        .map((b) => ({
            id: String(b.id),
            name: String(b.name).trim(),
            icon: String(b.icon || (scope === "chores" ? "✨" : "🏡")),
            isDefault: false,
            backdrop: String(b.backdrop || ""),
            lists: Array.isArray(b.lists) && b.lists.length > 0
                ? b.lists.map((l, idx) => {
                    const pal = CUSTOM_LIST_PALETTE[idx % CUSTOM_LIST_PALETTE.length];
                    return {
                        id: String(l.id || `lst_${idx}`),
                        label: String(l.label || "List"),
                        icon: String(l.icon || "📌"),
                        light: l.light || pal.light,
                        dark: l.dark || pal.dark,
                        accent: l.accent || pal.accent
                    };
                })
                : [
                    { id: "todo",  label: "To Do",       icon: "📋", ...CUSTOM_LIST_PALETTE[0] },
                    { id: "doing", label: "In Progress", icon: "✨", ...CUSTOM_LIST_PALETTE[2] },
                    { id: "done",  label: "Completed",   icon: "✓",  ...CUSTOM_LIST_PALETTE[4] }
                ]
        }));

    return [defaultBoard, ...custom];
}

async function saveBoardsForScope(scope, nextCustomBoards) {
    const store = getHomeBoardsStore();
    const clean = (Array.isArray(nextCustomBoards) ? nextCustomBoards : [])
        .filter((b) => b && b.id && b.id !== "default" && String(b.name || "").trim())
        .map((b) => ({
            id: String(b.id),
            name: String(b.name).trim(),
            icon: String(b.icon || "🏡"),
            backdrop: String(b.backdrop || ""),
            lists: (Array.isArray(b.lists) ? b.lists : []).map((l, idx) => ({
                id: String(l.id || `lst_${idx}`),
                label: String(l.label || "List").trim(),
                icon: String(l.icon || "📌")
            }))
        }));

    await saveUserPrefs({
        homeBoards: {
            ...store,
            [scope]: clean
        }
    });
}

function getActiveBoardForTab() {
    if (homeStore.activeTab === "chores") {
        const boards = getBoardsForScope("chores");
        const found = boards.find((b) => b.id === homeStore.activeChoreBoardId);
        if (!found) homeStore.activeChoreBoardId = "default";
        return found || boards[0];
    }
    if (homeStore.activeTab === "maintenance") {
        const boards = getBoardsForScope("maintenance");
        const found = boards.find((b) => b.id === homeStore.activeMaintBoardId);
        if (!found) homeStore.activeMaintBoardId = "default";
        return found || boards[0];
    }
    return null;
}

function isDoneListLabel(label = "") {
    return /\b(done|complete|completed|finished)\b/i.test(String(label || ""));
}

// ============================================================================
// CORE HELPERS: LEGACY VEHICLE MERGE, DATES, COVER, LABELS & PHOTO COMPRESSOR
// ============================================================================

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

export function advanceByFrequency(isoStr, freq) {
    const d = new Date((isoStr || getTodayISO()) + "T00:00:00");
    if (freq === "daily") d.setDate(d.getDate() + 1);
    else if (freq === "weekly") d.setDate(d.getDate() + 7);
    else if (freq === "biweekly") d.setDate(d.getDate() + 14);
    else if (freq === "monthly") d.setMonth(d.getMonth() + 1);
    else if (freq === "seasonal") d.setMonth(d.getMonth() + 3);
    else if (freq === "yearly") d.setFullYear(d.getFullYear() + 1);
    else return null;
    return getTodayISO(d);
}

function getRecordMeta(typeId) {
    return RECORD_TYPE_META[typeId] || RECORD_TYPE_META.chore;
}

/**
 * Merges state.homeItems with any legacy Vehicle Maintenance records still
 * sitting in state.extras (moduleType === 'vehicle') so nothing is lost.
 */
function getCombinedHomeItems() {
    const primary = Array.isArray(state.homeItems) ? state.homeItems : [];
    const migratedExtrasIds = new Set(primary.map((i) => i.migratedFromExtrasId).filter(Boolean));
    const legacyVehicles = (state.extras || [])
        .filter((e) => e && e.moduleType === "vehicle" && !migratedExtrasIds.has(e.id))
        .map((e) => ({
            id: `legacy_veh_${e.id}`,
            _legacyExtrasId: e.id,
            recordType: "vehicle",
            title: e.title || "Vehicle Service",
            vehicleName: e.vehicleName || "",
            mileage: e.mileage || "",
            startDate: e.startDate || "",
            dueDate: e.dueDate || "",
            cost: Number(e.price) || 0,
            vendor: e.location || "",
            room: "Garage",
            frequency: "once",
            assignedTo: e.profileId || "all",
            status: e.completed ? "done" : "planned",
            progress: e.completed ? 100 : 0,
            completed: Boolean(e.completed),
            notes: e.notes || "",
            boardId: "default",
            listId: "",
            labels: [],
            checklist: [],
            links: e.link ? [{ id: "hlk_leg", title: "Link", url: e.link }] : [],
            comments: [],
            createdBy: e.createdBy || state.userId
        }));

    return [...primary, ...legacyVehicles];
}

async function ensureHomeItemInPrimaryCollection(item, patch = {}) {
    if (!item || !state.householdId) return item;
    if (!item._legacyExtrasId) {
        await updateDoc(householdDocRef(state.householdId, "home", item.id), {
            ...patch,
            updatedAt: serverTimestamp()
        });
        return { ...item, ...patch };
    }

    const legacyId = item._legacyExtrasId;
    const { id: _ignoreId, _legacyExtrasId: _ignoreLeg, ...cleanBase } = item;
    const ref = await addDoc(householdCol(state.householdId, "home"), {
        ...cleanBase,
        ...patch,
        recordType: "vehicle",
        migratedFromExtrasId: legacyId,
        createdBy: item.createdBy || state.userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    });

    try {
        await deleteDoc(householdDocRef(state.householdId, "extras", legacyId));
    } catch (_) {
        // Safe fallback: migratedFromExtrasId deduplicates it automatically
    }

    return { ...cleanBase, ...patch, id: ref.id, migratedFromExtrasId: legacyId };
}

function resolveHomeCoverVisual(item) {
    const meta = getRecordMeta(item?.recordType);
    const hasCustom = Boolean(String(item?.coverColor || "").trim());
    const visual = resolveCardCoverVisual({
        coverColor: hasCustom ? item.coverColor : meta.defaultCover,
        coverPattern: item?.coverPattern || "none",
        coverMode: item?.coverMode === "full" ? "full" : "banner"
    });
    if (visual) {
        return { ...visual, accent: meta.accent };
    }
    return {
        id: meta.defaultCover,
        css: `linear-gradient(135deg, ${meta.accent}, #f59e0b)`,
        tintLight: "rgba(255, 255, 255, 0.90)",
        tintDark: "rgba(22, 30, 48, 0.88)",
        border: "rgba(255, 255, 255, 0.55)",
        patternCls: "",
        mode: item?.coverMode === "full" ? "full" : "banner",
        accent: meta.accent
    };
}

function getHomeLabelsCatalog() {
    const raw = state.userPrefs?.homeLabelsCatalog;
    if (Array.isArray(raw) && raw.length > 0) {
        return raw
            .filter((lb) => lb && lb.id && lb.label)
            .map((lb) => ({ id: String(lb.id), label: String(lb.label), color: String(lb.color || "#f97316") }));
    }
    return DEFAULT_HOME_LABELS.map((lb) => ({ ...lb }));
}

async function saveHomeLabelsCatalog(nextLabels) {
    const clean = (Array.isArray(nextLabels) ? nextLabels : [])
        .filter((lb) => lb && lb.id && String(lb.label || "").trim())
        .map((lb) => ({
            id: String(lb.id),
            label: String(lb.label).trim(),
            color: String(lb.color || "#f97316")
        }));
    await saveUserPrefs({ homeLabelsCatalog: clean });
}

function normalizeHomeChecklist(item) {
    if (Array.isArray(item?.checklist)) {
        return item.checklist
            .filter((x) => x && String(x.title || "").trim())
            .map((x, idx) => ({
                id: String(x.id || `hcl_${idx}`),
                title: String(x.title).trim(),
                done: Boolean(x.done)
            }));
    }
    return [];
}

function normalizeHomeLinks(item) {
    const links = Array.isArray(item?.links)
        ? item.links.filter((lk) => lk && lk.url).map((lk, i) => ({
            id: String(lk.id || `hlk_${i}`),
            title: String(lk.title || lk.url),
            url: String(lk.url)
        }))
        : [];
    if (item?.url && !links.some((l) => l.url === item.url)) {
        links.unshift({ id: "hlk_primary", title: "Document / Portal Link", url: String(item.url) });
    }
    return links;
}

function resolveItemBoardId(item, validBoardIds) {
    const bid = String(item?.boardId || "default");
    return validBoardIds.has(bid) ? bid : "default";
}

function resolveChoreColumnId(chore, todayISO, board) {
    if (board && !board.isDefault) {
        const validIds = new Set(board.lists.map((l) => l.id));
        if (chore.listId && validIds.has(chore.listId)) return chore.listId;
        if (chore.completed) {
            const doneCol = board.lists.find((l) => isDoneListLabel(l.label));
            if (doneCol) return doneCol.id;
        }
        return board.lists[0]?.id || "todo";
    }
    if (chore.completed) return "done";
    if (!chore.dueDate || chore.dueDate === todayISO) return "today";
    if (chore.dueDate < todayISO) return "overdue";
    return "upcoming";
}

function resolveMaintColumnId(item, board = null) {
    if (board && !board.isDefault) {
        const validIds = new Set(board.lists.map((l) => l.id));
        if (item.listId && validIds.has(item.listId)) return item.listId;
        if (item.completed) {
            const doneCol = board.lists.find((l) => isDoneListLabel(l.label));
            if (doneCol) return doneCol.id;
        }
        return board.lists[0]?.id || "todo";
    }
    if (item.completed || item.status === "done" || Number(item.progress) >= 100) return "done";
    if (item.status === "waiting") return "waiting";
    if (item.status === "in_progress" || (Number(item.progress) > 0 && Number(item.progress) < 100)) return "in_progress";
    return "planned";
}

function getCurrentActor() {
    const linked = (state.profiles || []).find((p) => p.linkedUid === state.userId)
        || (state.activeProfileId && state.activeProfileId !== "all" ? getProfileById(state.activeProfileId) : null)
        || state.profiles?.[0]
        || null;
    return {
        uid: state.userId || "local",
        name: linked?.name || state.user?.displayName || "Family Member",
        avatar: linked?.avatar || "chibi-star",
        photoUrl: linked?.photoUrl || ""
    };
}

function compressPhotoFile(file, maxDim = 540, quality = 0.78) {
    return new Promise((resolve, reject) => {
        if (!file) { reject(new Error("No file selected.")); return; }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Unsupported image format."));
            img.onload = () => {
                const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                const w = Math.max(1, Math.round(img.width * scale));
                const h = Math.max(1, Math.round(img.height * scale));
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d");
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
    });
}

async function toggleHomeItemCompletion(item, anchorEl = null) {
    if (!item || !state.householdId) return;

    if (item.recordType === "chore") {
        const isDone = !Boolean(item.completed);
        const nextCount = isDone
            ? (Number(item.completionCount) || 0) + 1
            : Math.max(0, (Number(item.completionCount) || 1) - 1);

        if (isDone && item.frequency && item.frequency !== "once") {
            const nextDue = advanceByFrequency(item.dueDate, item.frequency);
            await ensureHomeItemInPrimaryCollection(item, {
                dueDate: nextDue,
                completionCount: nextCount,
                lastCompletedAt: new Date().toISOString(),
                completed: false
            });
            showToast(`Nice work! "${item.title}" rescheduled for ${formatDateShort(nextDue)}.`, "success");
        } else {
            await ensureHomeItemInPrimaryCollection(item, {
                completed: isDone,
                completionCount: nextCount,
                lastCompletedAt: isDone ? new Date().toISOString() : null
            });
        }

        if (isDone) {
            if (anchorEl) {
                const rect = anchorEl.getBoundingClientRect();
                createSparkleAnimation(rect.left + 10, rect.top + 10);
            }
            await evaluateCustomRules("chore_completed", {
                title: item.title,
                category: item.room || "Cleaning",
                profileId: item.assignedTo || "all"
            }, showToast);
        }
        return;
    }

    if (["maintenance", "project", "vehicle"].includes(item.recordType)) {
        const nextDone = !Boolean(item.completed);
        if (nextDone && (item.recordType === "maintenance" || item.recordType === "vehicle") && item.frequency && item.frequency !== "once") {
            const nextDue = advanceByFrequency(item.dueDate, item.frequency);
            await ensureHomeItemInPrimaryCollection(item, {
                dueDate: nextDue,
                lastCompletedAt: getTodayISO(),
                status: "planned",
                completed: false
            });
            showToast(`Logged! Next ${item.frequency} service due ${formatDateShort(nextDue)}.`, "success");
        } else {
            await ensureHomeItemInPrimaryCollection(item, {
                completed: nextDone,
                status: nextDone ? "done" : "in_progress",
                progress: nextDone ? 100 : (Number(item.progress) >= 100 ? 50 : (Number(item.progress) || 0)),
                lastCompletedAt: nextDone ? getTodayISO() : (item.lastCompletedAt || null)
            });
            if (nextDone) showToast(`Completed "${item.title}"! ✨`, "success");
        }
        if (nextDone && anchorEl) {
            const rect = anchorEl.getBoundingClientRect();
            createSparkleAnimation(rect.left + 10, rect.top + 10);
        }
    }
}

// ============================================================================
// BOARD MANAGEMENT MODALS (+ NEW BOARD, RENAME/DELETE, + ADD LIST, BACKDROP)
// ============================================================================

function openHomeBackdropModal(currentBackdrop, { boardScope = "", boardId = "default", onSaved = null } = {}) {
    let picked = normalizeBackdropId(currentBackdrop || "sunlit_studio");
    const isCustomBoard = Boolean(boardScope && boardId && boardId !== "default");

    openModal(isCustomBoard ? "🎨 Board Backdrop Theme" : "🎨 Home & Household Studio Backdrop", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Pick any of the 14 Luminous Studio backdrops${isCustomBoard ? " for this board" : " for your Home & Household canvas"}.</p>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto custom-scroll pr-1">
                ${BOARD_BACKDROPS.map((bd) => `
                    <button type="button" data-hm-bd-pick="${bd.id}" class="p-2 rounded-2xl border text-left transition-all cursor-pointer ${picked === bd.id ? "ring-2 ring-teal-400 border-transparent" : "app-border"}">
                        <div class="h-10 rounded-xl mb-1.5 shadow-inner" style="background:${bd.preview};"></div>
                        <span class="text-[11px] font-extrabold block truncate">${escapeHtml(bd.label)}</span>
                        <span class="text-[9.5px] muted-text block truncate">${escapeHtml(bd.desc)}</span>
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="hm-bd-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="hm-bd-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Apply Theme</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-hm-bd-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    picked = btn.dataset.hmBdPick;
                    bodyEl.querySelectorAll("[data-hm-bd-pick]").forEach((x) => {
                        x.classList.toggle("ring-2", x.dataset.hmBdPick === picked);
                        x.classList.toggle("ring-teal-400", x.dataset.hmBdPick === picked);
                    });
                });
            });
            bodyEl.querySelector("#hm-bd-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#hm-bd-save")?.addEventListener("click", async () => {
                if (isCustomBoard) {
                    const customBoards = getBoardsForScope(boardScope).filter((b) => !b.isDefault);
                    const updated = customBoards.map((b) => b.id === boardId ? { ...b, backdrop: picked } : b);
                    await saveBoardsForScope(boardScope, updated);
                } else {
                    homeStore.backdrop = picked;
                    await saveUserPrefs({ homeBackdrop: picked });
                }
                closeModal();
                showToast("Studio backdrop updated!", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openBoardEditorModal(scope, existingBoard = null, { onSaved = null } = {}) {
    const isEdit = Boolean(existingBoard && !existingBoard.isDefault);
    let pickedIcon = existingBoard?.icon || (scope === "chores" ? "✨" : "🏡");
    let pickedBackdrop = normalizeBackdropId(existingBoard?.backdrop || homeStore.backdrop || "sunlit_studio");
    const defaultListText = scope === "chores"
        ? "Daily Reset\nWeekly Deep Clean\nCompleted"
        : "Planned\nIn Progress\nWaiting / Parts\nCompleted";
    const initListsText = isEdit
        ? (existingBoard.lists || []).map((l) => l.label).join("\n")
        : defaultListText;

    openModal(
        isEdit ? `Edit ${scope === "chores" ? "Chore" : "Maintenance"} Board` : `+ New ${scope === "chores" ? "Chores" : "Maintenance & Projects"} Board`,
        `
        <form id="hm-board-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Board Name *</label>
                <input name="name" required value="${escapeHtml(existingBoard?.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="${scope === "chores" ? "e.g., Spring Deep Clean, Kids Chore Chart, Laundry Day" : "e.g., Garage & Cars, Backyard Remodel, Seasonal Upkeep"}">
            </div>

            <div class="space-y-1.5">
                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Board Icon</p>
                <div class="flex flex-wrap gap-1.5">
                    ${BOARD_ICON_CHOICES.map((ic) => `
                        <button type="button" data-hmb-icon="${ic}" class="w-8 h-8 rounded-xl text-base flex items-center justify-center cursor-pointer ${pickedIcon === ic ? "btn-primary" : "subtle-card hover:brightness-105"}">${ic}</button>
                    `).join("")}
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Kanban Columns / Lists (one per line)</label>
                <textarea name="lists" rows="3" required class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="To Do&#10;In Progress&#10;Completed">${escapeHtml(initListsText)}</textarea>
            </div>

            <div class="space-y-1.5">
                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Board Backdrop Theme</p>
                <div class="grid grid-cols-3 sm:grid-cols-5 gap-1.5 max-h-36 overflow-y-auto custom-scroll pr-0.5">
                    ${BOARD_BACKDROPS.map((bd) => `
                        <button type="button" data-hmb-bd="${bd.id}" title="${escapeHtml(bd.label)}" class="h-8 rounded-xl border-2 cursor-pointer ${pickedBackdrop === bd.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/30"}" style="background:${bd.preview};"></button>
                    `).join("")}
                </div>
            </div>

            <div class="flex flex-wrap gap-2 pt-1">
                ${isEdit ? `<button type="button" id="hm-board-del" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">🗑 Delete Board</button>` : ""}
                <button type="button" id="hm-board-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save Board" : "Create Board"}</button>
            </div>
        </form>
        `,
        {
            maxWidth: "max-w-lg",
            onMount: (bodyEl) => {
                bodyEl.querySelectorAll("[data-hmb-icon]").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedIcon = btn.dataset.hmbIcon;
                        bodyEl.querySelectorAll("[data-hmb-icon]").forEach((b) => {
                            b.className = `w-8 h-8 rounded-xl text-base flex items-center justify-center cursor-pointer ${b.dataset.hmbIcon === pickedIcon ? "btn-primary" : "subtle-card hover:brightness-105"}`;
                        });
                    });
                });
                bodyEl.querySelectorAll("[data-hmb-bd]").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedBackdrop = btn.dataset.hmbBd;
                        bodyEl.querySelectorAll("[data-hmb-bd]").forEach((b) => {
                            const on = b.dataset.hmbBd === pickedBackdrop;
                            b.classList.toggle("border-white", on);
                            b.classList.toggle("ring-2", on);
                            b.classList.toggle("ring-teal-400", on);
                            b.classList.toggle("scale-105", on);
                        });
                    });
                });

                bodyEl.querySelector("#hm-board-cancel")?.addEventListener("click", closeModal);

                bodyEl.querySelector("#hm-board-del")?.addEventListener("click", async () => {
                    const ok = await confirmDeleteModal({
                        title: "Delete this board?",
                        itemName: existingBoard.name,
                        message: "Any cards on this board will safely move back to the default board."
                    });
                    if (!ok) return;
                    const customBoards = getBoardsForScope(scope).filter((b) => !b.isDefault && b.id !== existingBoard.id);
                    await saveBoardsForScope(scope, customBoards);
                    if (scope === "chores") homeStore.activeChoreBoardId = "default";
                    else homeStore.activeMaintBoardId = "default";
                    closeModal();
                    showToast(`Deleted board "${existingBoard.name}". Cards moved to default board.`, "info");
                    if (typeof onSaved === "function") onSaved();
                });

                bodyEl.querySelector("#hm-board-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const name = String(fd.get("name") || "").trim();
                    if (!name) return;

                    const rawLines = String(fd.get("lists") || "")
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean);
                    if (rawLines.length === 0) {
                        showToast("Add at least one column/list name.", "warning");
                        return;
                    }

                    const existingByLabel = new Map((existingBoard?.lists || []).map((l) => [l.label.toLowerCase(), l]));
                    const ts = Date.now().toString(36);
                    const nextLists = rawLines.map((label, idx) => {
                        const prev = existingByLabel.get(label.toLowerCase());
                        return {
                            id: prev?.id || `lst_${ts}_${idx}`,
                            label,
                            icon: prev?.icon || (isDoneListLabel(label) ? "✓" : "📌")
                        };
                    });

                    const customBoards = getBoardsForScope(scope).filter((b) => !b.isDefault);
                    if (isEdit) {
                        const updated = customBoards.map((b) => b.id === existingBoard.id
                            ? { ...b, name, icon: pickedIcon, backdrop: pickedBackdrop, lists: nextLists }
                            : b
                        );
                        await saveBoardsForScope(scope, updated);
                        showToast(`Updated board "${name}"!`, "success");
                    } else {
                        const newId = `hmb_${scope}_${ts}`;
                        await saveBoardsForScope(scope, [
                            ...customBoards,
                            { id: newId, name, icon: pickedIcon, backdrop: pickedBackdrop, lists: nextLists }
                        ]);
                        if (scope === "chores") homeStore.activeChoreBoardId = newId;
                        else homeStore.activeMaintBoardId = newId;
                        showToast(`Created board "${name}"! ✨`, "success");
                    }
                    closeModal();
                    if (typeof onSaved === "function") onSaved();
                });
            }
        }
    );
}

function openAddCustomListModal(scope, board, onSaved = null) {
    if (!board || board.isDefault) return;
    openModal(`+ Add List to "${board.name}"`, `
        <form id="hm-add-list-form" class="space-y-3.5">
            <input name="label" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Waiting on Parts, Weekend Sprint, Inspect">
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="hm-list-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Add List</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-md",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#hm-list-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#hm-add-list-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const label = String(new FormData(e.target).get("label") || "").trim();
                if (!label) return;
                const customBoards = getBoardsForScope(scope).filter((b) => !b.isDefault);
                const updated = customBoards.map((b) => {
                    if (b.id !== board.id) return b;
                    return {
                        ...b,
                        lists: [...b.lists, { id: `lst_${Date.now().toString(36)}`, label, icon: isDoneListLabel(label) ? "✓" : "📌" }]
                    };
                });
                await saveBoardsForScope(scope, updated);
                closeModal();
                showToast(`Added list "${label}"!`, "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderHomeManager(container, navigate) {
    if (!container) return;

    if (state.userPrefs?.homeCardDensity === "compact" || state.userPrefs?.homeCardDensity === "rich") {
        homeStore.cardDensity = state.userPrefs.homeCardDensity;
    }
    if (state.userPrefs?.homeBackdrop) {
        homeStore.backdrop = normalizeBackdropId(state.userPrefs.homeBackdrop);
    }

    const rawTrackers = resolveHomeManagerTrackers(state.profiles, state.activeProfileId);

    const deepLink = consumePendingDeepLink("household");
    if (deepLink) {
        const sub = deepLink.subtab || "";
        if (sub === "chore" || sub === "chores") {
            homeStore.activeTab = "chores";
            homeStore.activeChoreBoardId = "default";
            homeStore.assigneeFilter = "all";
            homeStore.roomFilter = "all";
            homeStore.labelFilter = "all";
            homeStore.searchTerm = "";
        } else if (sub === "maintenance" || sub === "project" || sub === "vehicle") {
            homeStore.activeTab = "maintenance";
            homeStore.activeMaintBoardId = "default";
            homeStore.maintTypeFilter = sub === "vehicle" ? "vehicle" : "all";
            homeStore.roomFilter = "all";
            homeStore.labelFilter = "all";
            homeStore.searchTerm = "";
        } else if (sub === "appliance" || sub === "appliances" || sub === "inventory") {
            homeStore.activeTab = "appliances";
            homeStore.roomFilter = "all";
            homeStore.searchTerm = "";
        } else if (sub === "utility" || sub === "document" || sub === "docs") {
            homeStore.activeTab = "docs";
            homeStore.searchTerm = "";
        }
        if (!rawTrackers[homeStore.activeTab]) {
            homeStore.showAllTabs = true;
        }
    }

    const homeTrackers = homeStore.showAllTabs
        ? { ...rawTrackers, chores: true, maintenance: true, appliances: true, docs: true }
        : rawTrackers;

    const tabOrder = ["chores", "maintenance", "appliances", "docs"];
    if (!homeTrackers[homeStore.activeTab]) {
        homeStore.activeTab = tabOrder.find((t) => homeTrackers[t]) || "chores";
    }
    const isChoresOnly = Boolean(rawTrackers.isChoresOnly && !homeStore.showAllTabs);

    const allHome = getCombinedHomeItems();
    const chores = allHome.filter((i) => i.recordType === "chore");
    const maintenance = allHome.filter((i) => i.recordType === "maintenance");
    const projects = allHome.filter((i) => i.recordType === "project");
    const vehicles = allHome.filter((i) => i.recordType === "vehicle");
    const appliances = allHome.filter((i) => i.recordType === "appliance");
    const inventory = allHome.filter((i) => i.recordType === "inventory");
    const utilities = allHome.filter((i) => i.recordType === "utility");
    const homeDocs = allHome.filter((i) => i.recordType === "document");

    const openChoresCount = chores.filter((c) => !c.completed).length;
    const dueUpkeepCount = [...maintenance, ...vehicles].filter((m) => !m.completed && m.dueDate && (getDaysFromToday(m.dueDate) ?? 99) <= 14).length;
    const expiringWarranties = appliances.filter((a) => a.warrantyExpiry && (getDaysFromToday(a.warrantyExpiry) ?? 999) <= 45).length;
    const totalInventoryVal = inventory.reduce((sum, item) => sum + ((Number(item.value) || 0) * (Number(item.quantity) || 1)), 0);

    const activeBoard = getActiveBoardForTab();
    const effectiveBackdropId = (activeBoard && !activeBoard.isDefault && activeBoard.backdrop)
        ? normalizeBackdropId(activeBoard.backdrop)
        : homeStore.backdrop;
    const backdrop = getBoardBackdropMeta(effectiveBackdropId);
    const canDelete = isAdultOrCaregiver();

    container.innerHTML = `
        <div class="space-y-5 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(234,88,12,0.14), rgba(245,158,11,0.10), rgba(20,184,166,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("household", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                            ${isChoresOnly ? "Family Chores, Cleaning &amp; Helper Streaks" : "Chores, Home &amp; Vehicle Maintenance, Projects, Appliances &amp; Docs • Synced to Calendar"}
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">
                            ${isChoresOnly ? "Chores &amp; Helpers" : "Home &amp; Household Studio"}
                        </h1>
                        <p class="text-sm muted-text mt-0.5">
                            ${isChoresOnly
                                ? "Check off daily and weekly chores to build your household helper streak."
                                : "Create custom boards for chores, home &amp; vehicle maintenance, projects, warranties, utilities &amp; documents—auto-synced with Calendar &amp; My Day."
                            }
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    ${!isChoresOnly ? `
                        <button type="button" id="home-add-vehicle-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                            <span>🚗</span>
                            <span>+ Vehicle</span>
                        </button>
                        <button type="button" id="home-add-maint-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                            <span>🔧</span>
                            <span>+ Maint / Project</span>
                        </button>
                    ` : ""}
                    <button type="button" id="home-add-chore-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Chore / Cleaning
                    </button>
                </div>
            </section>

            <!-- 4 KPI SNAPSHOT CARDS -->
            ${!isChoresOnly ? `
                <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Pending Chores</p>
                        <p class="font-display text-2xl font-extrabold mt-1">${openChoresCount}</p>
                        <p class="text-[11px] muted-text mt-0.5">${chores.length} total scheduled</p>
                    </div>
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Home &amp; Vehicle Due</p>
                        <p class="font-display text-2xl font-extrabold ${dueUpkeepCount > 0 ? "text-amber-600 dark:text-amber-400" : ""} mt-1">${dueUpkeepCount}</p>
                        <p class="text-[11px] muted-text mt-0.5">${vehicles.length} vehicle • ${projects.filter((p) => !p.completed).length} project(s)</p>
                    </div>
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Appliances &amp; Warranties</p>
                        <p class="font-display text-2xl font-extrabold mt-1">${appliances.length}</p>
                        <p class="text-[11px] ${expiringWarranties > 0 ? "text-rose-500 font-bold" : "muted-text"} mt-0.5">${expiringWarranties > 0 ? `${expiringWarranties} expiring soon` : "All warranties current"}</p>
                    </div>
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Home Inventory Value</p>
                        <p class="font-display text-2xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">${formatCurrency(totalInventoryVal)}</p>
                        <p class="text-[11px] muted-text mt-0.5">${inventory.length} cataloged item(s)</p>
                    </div>
                </section>
            ` : ""}

            <!-- TRACKER-WIRED SUBTABS -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    ${homeTrackers.chores ? `
                        <button type="button" data-home-tab="chores" class="subtab-btn inline-flex items-center gap-1.5 ${homeStore.activeTab === "chores" ? "active font-bold" : ""}">
                            ${renderKawaiiIcon("household", { size: "xs", animate: false })}
                            <span>Chores &amp; Cleaning (${openChoresCount})</span>
                        </button>
                    ` : ""}
                    ${homeTrackers.maintenance ? `
                        <button type="button" data-home-tab="maintenance" class="subtab-btn inline-flex items-center gap-1.5 ${homeStore.activeTab === "maintenance" ? "active font-bold" : ""}">
                            ${renderKawaiiIcon("customize", { size: "xs", animate: false })}
                            <span>Maintenance, Vehicles &amp; Projects (${maintenance.length + projects.length + vehicles.length})</span>
                        </button>
                    ` : ""}
                    ${homeTrackers.appliances ? `
                        <button type="button" data-home-tab="appliances" class="subtab-btn inline-flex items-center gap-1.5 ${homeStore.activeTab === "appliances" ? "active font-bold" : ""}">
                            ${renderKawaiiIcon("home", { size: "xs", animate: false })}
                            <span>Appliances &amp; Inventory (${appliances.length + inventory.length})</span>
                        </button>
                    ` : ""}
                    ${homeTrackers.docs ? `
                        <button type="button" data-home-tab="docs" class="subtab-btn inline-flex items-center gap-1.5 ${homeStore.activeTab === "docs" ? "active font-bold" : ""}">
                            ${renderKawaiiIcon("notes", { size: "xs", animate: false })}
                            <span>Utilities, Supplies &amp; Docs</span>
                        </button>
                    ` : ""}
                </div>

                ${(rawTrackers.hiddenTabCount > 0 || homeStore.showAllTabs) ? `
                    <button type="button" id="home-toggle-all-tabs-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                        ${homeStore.showAllTabs ? "Profile Trackers" : `All Tabs (+${rawTrackers.hiddenTabCount})`}
                    </button>
                ` : ""}
            </div>

            <!-- LUMINOUS STUDIO CANVAS -->
            <div class="wk-board-canvas wk-bd-${escapeHtml(backdrop.id)} space-y-4">
                ${(homeStore.activeTab === "chores" && !isChoresOnly)
                    ? renderBoardSwitcherBar("chores", chores)
                    : homeStore.activeTab === "maintenance"
                        ? renderBoardSwitcherBar("maintenance", [...maintenance, ...projects, ...vehicles])
                        : ""
                }

                ${renderStudioControlBar(isChoresOnly)}

                <div>
                    ${homeStore.activeTab === "chores"
                        ? renderChoresStudioTab(chores, deepLink?.itemId || "")
                        : homeStore.activeTab === "maintenance"
                            ? renderMaintenanceProjectsStudioTab(maintenance, projects, vehicles, deepLink?.itemId || "")
                            : homeStore.activeTab === "appliances"
                                ? renderAppliancesInventoryStudioTab(appliances, inventory)
                                : renderUtilitiesDocsStudioTab(utilities, homeDocs)
                    }
                </div>
            </div>
        </div>
    `;

    bindHomeEvents(container, navigate, allHome, canDelete);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-home-card="${safeId}"]`)
                || container.querySelector(`[data-home-card="legacy_veh_${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// CUSTOM BOARD SWITCHER BAR (CHORES & MAINTENANCE/PROJECTS)
// ============================================================================

function renderBoardSwitcherBar(scope, scopeItems) {
    const boards = getBoardsForScope(scope);
    const validIds = new Set(boards.map((b) => b.id));
    const activeId = scope === "chores" ? homeStore.activeChoreBoardId : homeStore.activeMaintBoardId;
    const activeBoard = boards.find((b) => b.id === activeId) || boards[0];

    const counts = {};
    scopeItems.forEach((it) => {
        const bid = resolveItemBoardId(it, validIds);
        counts[bid] = (counts[bid] || 0) + 1;
    });

    return `
        <div class="hm-board-bar">
            <div class="hm-board-pills">
                ${boards.map((b) => `
                    <button
                        type="button"
                        data-hm-switch-board="${escapeHtml(b.id)}"
                        data-hm-board-scope="${scope}"
                        class="hm-board-pill ${b.id === activeBoard.id ? "is-active" : ""}"
                    >
                        <span>${escapeHtml(b.icon)}</span>
                        <span>${escapeHtml(b.name)}</span>
                        <span class="hm-board-pill-count">${counts[b.id] || 0}</span>
                    </button>
                `).join("")}

                <button
                    type="button"
                    data-hm-new-board="${scope}"
                    class="hm-board-pill !border-dashed !border-teal-500/55 text-teal-700 dark:text-teal-300"
                    title="Create a new custom board"
                >
                    <span>+ New Board</span>
                </button>
            </div>

            ${!activeBoard.isDefault ? `
                <div class="flex items-center gap-1.5 flex-shrink-0">
                    <button type="button" data-hm-add-list="${scope}" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">+ Add List</button>
                    <button type="button" data-hm-edit-board="${scope}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit or delete board">
                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                    </button>
                </div>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// SHARED LUMINOUS STUDIO CONTROL BAR (CHIBI FILTER • SEARCH • DENSITY • THEME)
// ============================================================================

function renderStudioControlBar(isChoresOnly) {
    const isRich = homeStore.cardDensity !== "compact";
    const allLabels = getHomeLabelsCatalog();
    const humanProfiles = (state.profiles || []).filter((p) => p.relationship !== "pet" && !(p.lifeStages || []).includes("pet"));
    const showBoardToggle = homeStore.activeTab === "chores" || homeStore.activeTab === "maintenance";
    const currentViewMode = homeStore.activeTab === "chores" ? homeStore.choreViewMode : homeStore.maintViewMode;
    const hasFilter = Boolean(
        homeStore.assigneeFilter !== "all"
        || homeStore.roomFilter !== "all"
        || homeStore.labelFilter !== "all"
        || homeStore.maintTypeFilter !== "all"
        || homeStore.searchTerm.trim()
    );

    return `
        <div class="surface-card rounded-2xl p-3 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                    <input type="search" id="home-search-inp" value="${escapeHtml(homeStore.searchTerm)}" class="app-input px-3 py-1.5 rounded-full text-xs w-44 sm:w-56" placeholder="Search items, vehicles, rooms, vendors...">

                    ${homeStore.activeTab !== "docs" ? `
                        <select id="home-room-filter" class="app-input px-2.5 py-1.5 rounded-full text-[11px] font-semibold">
                            <option value="all" ${homeStore.roomFilter === "all" ? "selected" : ""}>All Rooms</option>
                            ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${homeStore.roomFilter === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                        </select>
                    ` : ""}

                    <select id="home-label-filter" class="app-input px-2.5 py-1.5 rounded-full text-[11px] font-semibold">
                        <option value="all" ${homeStore.labelFilter === "all" ? "selected" : ""}>All Labels</option>
                        ${allLabels.map((lb) => `<option value="${escapeHtml(lb.id)}" ${homeStore.labelFilter === lb.id ? "selected" : ""}>🏷️ ${escapeHtml(lb.label)}</option>`).join("")}
                    </select>

                    ${homeStore.activeTab === "maintenance" ? `
                        <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5">
                            ${[
                                { id: "all",         label: "All" },
                                { id: "maintenance", label: "🔧 Maint" },
                                { id: "project",     label: "🏡 Projects" },
                                { id: "vehicle",     label: "🚗 Vehicles" }
                            ].map((opt) => `
                                <button type="button" data-maint-type-filter="${opt.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${homeStore.maintTypeFilter === opt.id ? "btn-primary" : "muted-text"}">${opt.label}</button>
                            `).join("")}
                        </div>
                    ` : ""}

                    ${hasFilter ? `<button type="button" id="home-clear-filters" class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/18 text-rose-600 dark:text-rose-300 cursor-pointer">Clear ✕</button>` : ""}
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    ${(homeStore.activeTab === "chores" || homeStore.activeTab === "maintenance") && humanProfiles.length > 0 ? `
                        <div class="flex flex-wrap items-center gap-1" title="Filter by assigned family member">
                            ${humanProfiles.slice(0, 6).map((p) => {
                                const on = homeStore.assigneeFilter === p.id;
                                return `
                                    <button type="button" data-home-person-pick="${escapeHtml(p.id)}" class="wk-member-filter-btn ${on ? "is-active" : "opacity-90 hover:opacity-100"}" title="Filter by ${escapeHtml(p.name)}">
                                        ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false, className: "!w-7 !h-7" })}
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    ` : ""}

                    ${showBoardToggle ? `
                        <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                            <button type="button" data-home-viewmode="board" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${currentViewMode === "board" ? "btn-primary" : "muted-text"}">🗂️ Board</button>
                            <button type="button" data-home-viewmode="grid" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${currentViewMode === "grid" ? "btn-primary" : "muted-text"}">▦ Grid</button>
                        </div>
                    ` : ""}

                    <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                        <button type="button" data-home-density="rich" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${isRich ? "btn-primary" : "muted-text"}">✨ Rich</button>
                        <button type="button" data-home-density="compact" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${!isRich ? "btn-primary" : "muted-text"}">Compact</button>
                    </div>

                    ${!isChoresOnly ? `<button type="button" id="home-backdrop-btn" class="icon-btn w-8 h-8 rounded-full text-xs flex items-center justify-center" title="Studio Backdrop Theme (14 Themes)">🎨</button>` : ""}
                </div>
            </div>
        </div>
    `;
}

// ============================================================================
// SHARED LUMINOUS HOME CARD RENDERER (IDENTICAL TO WORK PROJECTS STUDIO)
// ============================================================================

function renderLuminousHomeCard(item, { draggable = false, colKind = "" } = {}) {
    const isRich = homeStore.cardDensity !== "compact";
    const meta = getRecordMeta(item.recordType);
    const cover = resolveHomeCoverVisual(item);
    const allLabels = getHomeLabelsCatalog();
    const labels = (item.labels || []).map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
    const checklist = normalizeHomeChecklist(item);
    const clTotal = checklist.length;
    const clDone = checklist.filter((c) => c.done).length;
    const nextStep = isRich ? checklist.find((c) => !c.done) : null;
    const links = normalizeHomeLinks(item);
    const commentsCount = Array.isArray(item.comments) ? item.comments.length : 0;
    const assignee = getProfileById(item.assignedTo);

    const canCheck = ["chore", "maintenance", "project", "vehicle"].includes(item.recordType);
    const pct = clTotal > 0
        ? Math.round((clDone / clTotal) * 100)
        : (item.recordType === "project" ? (Number(item.progress) || 0) : (item.completed ? 100 : 0));
    const showMicroBar = clTotal > 0 || item.recordType === "project" || item.completed;

    const fullTintStyle = cover.mode === "full"
        ? `--card-tint-bg:${cover.tintLight}; --card-tint-bg-dark:${cover.tintDark}; --card-tint-border:${cover.border};`
        : "";

    const dueDays = item.dueDate ? getDaysFromToday(item.dueDate) : null;
    const isOverdue = !item.completed && dueDays !== null && dueDays < 0;
    const isDueToday = !item.completed && dueDays === 0;

    const warrantyDays = item.recordType === "appliance" && item.warrantyExpiry ? getDaysFromToday(item.warrantyExpiry) : null;
    const warrantyBadge = item.recordType === "appliance" && item.warrantyExpiry
        ? (warrantyDays < 0
            ? `<span class="wk-card-pro-pill bg-rose-500/18 text-rose-600 dark:text-rose-300 border-rose-400/40">⚠️ Expired ${escapeHtml(formatDateShort(item.warrantyExpiry))}</span>`
            : warrantyDays <= 30
                ? `<span class="wk-card-pro-pill bg-amber-500/18 text-amber-700 dark:text-amber-300 border-amber-400/40">⏳ Warranty ${warrantyDays}d</span>`
                : `<span class="wk-card-pro-pill bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">🛡️ Until ${escapeHtml(formatDateShort(item.warrantyExpiry))}</span>`)
        : "";

    const showTypeBadge = ["maintenance", "project", "vehicle"].includes(item.recordType);

    return `
        <article
            data-home-card="${escapeHtml(item.id)}"
            ${draggable ? `draggable="true" data-home-drag-id="${escapeHtml(item.id)}" data-home-drag-kind="${escapeHtml(colKind)}"` : ""}
            class="wk-project-card rounded-2xl overflow-hidden flex flex-col justify-between ${draggable ? "" : "!cursor-pointer"} ${cover.mode === "full" ? "is-full-tint" : ""} ${!isRich ? "is-compact" : ""} ${item.completed ? "opacity-80" : ""}"
            style="${fullTintStyle}"
            title="Click to open Home Studio"
        >
            <div class="wk-card-cover-banner ${isRich ? cover.patternCls : ""}" style="background:${escapeHtml(cover.css)}; ${cover.mode === "full" ? "height: 7px;" : ""}"></div>

            <div class="wk-card-body p-3 flex flex-col gap-2 flex-1">
                ${(labels.length > 0 || showTypeBadge) ? `
                    <div class="flex flex-wrap items-center gap-1">
                        ${showTypeBadge ? `
                            <span class="wk-label-pill" style="background:${escapeHtml(meta.accent)};">${meta.icon} ${escapeHtml(meta.short)}</span>
                        ` : ""}
                        ${labels.map((lb) => `<span class="wk-label-pill" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                    </div>
                ` : ""}

                <div class="flex items-start gap-2">
                    ${canCheck ? `
                        <button
                            type="button"
                            class="wk-card-check-btn home-quick-complete-btn mt-0.5 ${item.completed ? "is-done" : ""}"
                            data-home-id="${escapeHtml(item.id)}"
                            title="${item.completed ? "Mark incomplete" : (item.frequency && item.frequency !== "once" ? "Complete & schedule next" : "Mark complete")}"
                        >${item.completed ? "✓" : ""}</button>
                    ` : `<span class="text-base leading-none mt-0.5 flex-shrink-0">${meta.icon}</span>`}

                    <div class="min-w-0 flex-1 space-y-0.5">
                        <h3 class="font-display font-extrabold ${isRich ? "text-sm" : "text-xs"} leading-snug break-words ${item.completed ? "line-through opacity-75" : ""}">
                            ${escapeHtml(item.title || item.name || "Untitled")}
                            ${item.recordType === "inventory" && Number(item.quantity) > 1 ? `<span class="text-[11px] font-bold muted-text">×${Number(item.quantity)}</span>` : ""}
                        </h3>
                        ${item.recordType === "vehicle" && (item.vehicleName || item.mileage) ? `
                            <p class="text-[10.5px] font-bold secondary-text truncate">🚗 ${escapeHtml(item.vehicleName || "Vehicle")}${item.mileage ? ` • ${escapeHtml(item.mileage)} mi` : ""}</p>
                        ` : ""}
                        ${item.recordType === "appliance" && (item.brand || item.model) ? `
                            <p class="text-[10.5px] font-semibold muted-text truncate">${escapeHtml([item.brand, item.model].filter(Boolean).join(" • "))}</p>
                        ` : ""}
                        ${item.recordType === "utility" && (item.vendor || item.accountNo) ? `
                            <p class="text-[10.5px] font-semibold muted-text truncate">${escapeHtml([item.vendor, item.accountNo ? `Acct ${item.accountNo}` : ""].filter(Boolean).join(" • "))}</p>
                        ` : ""}
                    </div>

                    ${assignee ? renderAnimatedAvatar(assignee.avatar, { size: "xs", photoUrl: assignee.photoUrl || "", name: assignee.name, interactive: false, className: "!w-6 !h-6 flex-shrink-0" }) : ""}
                </div>

                ${item.imageUrl && isRich ? `
                    <img src="${escapeHtml(item.imageUrl)}" alt="" class="w-full h-28 object-cover rounded-xl border app-border" loading="lazy">
                ` : ""}

                ${isRich ? `
                    <div class="flex flex-wrap items-center gap-1">
                        ${item.room && item.recordType !== "vehicle" ? `<span class="wk-card-pro-pill">🏠 ${escapeHtml(item.room)}</span>` : ""}
                        ${item.recordType === "vehicle" && item.startDate ? `<span class="wk-card-pro-pill">🗓️ Start ${escapeHtml(formatDateShort(item.startDate).split(",")[0])}</span>` : ""}
                        ${item.dueDate ? `
                            <span class="wk-card-pro-pill ${isOverdue ? "bg-rose-500/18 text-rose-600 dark:text-rose-300 border-rose-400/40 font-extrabold" : isDueToday ? "bg-amber-500/18 text-amber-700 dark:text-amber-300 font-extrabold" : ""}">
                                📅 ${isOverdue ? `Late ${Math.abs(dueDays)}d` : isDueToday ? "Today" : escapeHtml(formatDateShort(item.dueDate).split(",")[0])}
                            </span>
                        ` : ""}
                        ${item.frequency && item.frequency !== "once" ? `<span class="wk-card-pro-pill">🔁 ${escapeHtml(item.frequency)}</span>` : ""}
                        ${item.vendor && item.recordType !== "utility" ? `<span class="wk-card-pro-pill truncate max-w-[130px]">${item.recordType === "vehicle" ? "🔧" : "👷"} ${escapeHtml(item.vendor)}</span>` : ""}
                        ${Number(item.budget) > 0 ? `<span class="wk-card-pro-pill font-mono">💰 ${formatCurrency(item.budget)}</span>` : ""}
                        ${Number(item.cost) > 0 ? `<span class="wk-card-pro-pill font-mono">💵 ${formatCurrency(item.cost)}${item.recordType === "utility" ? "/mo" : ""}</span>` : ""}
                        ${Number(item.value) > 0 ? `<span class="wk-card-pro-pill font-mono">💎 ${formatCurrency(item.value)}</span>` : ""}
                        ${warrantyBadge}
                    </div>

                    ${nextStep ? `
                        <div class="wk-next-step-pill">
                            <span class="text-teal-500 flex-shrink-0">↳</span>
                            <span class="truncate">Next: ${escapeHtml(nextStep.title)}</span>
                        </div>
                    ` : (item.notes ? `<p class="text-[11px] muted-text line-clamp-2 leading-snug">${escapeHtml(item.notes)}</p>` : "")}
                ` : `
                    <div class="flex flex-wrap items-center gap-1 text-[9.5px] muted-text font-bold">
                        ${item.recordType === "vehicle" && item.vehicleName ? `<span>${escapeHtml(item.vehicleName)}</span>` : (item.room ? `<span>${escapeHtml(item.room)}</span>` : "")}
                        ${item.dueDate ? `<span>• ${escapeHtml(formatDateShort(item.dueDate).split(",")[0])}</span>` : ""}
                        ${Number(item.cost) > 0 ? `<span>• ${formatCurrency(item.cost)}</span>` : ""}
                        ${Number(item.budget) > 0 ? `<span>• ${formatCurrency(item.budget)}</span>` : ""}
                    </div>
                `}

                <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10px] font-bold muted-text mt-auto">
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${clTotal > 0 ? `<span class="${clDone === clTotal ? "text-emerald-600 dark:text-emerald-300" : ""}">☑️ ${clDone}/${clTotal}</span>` : ""}
                        ${item.recordType === "project" && clTotal === 0 ? `<span>📊 ${pct}%</span>` : ""}
                        ${Number(item.completionCount) > 0 ? `<span class="text-emerald-600 dark:text-emerald-300" title="Total completions">✓${item.completionCount}</span>` : ""}
                        ${commentsCount > 0 ? `<span>💬 ${commentsCount}</span>` : ""}
                        ${links.length > 0 ? `<span>🔗 ${links.length}</span>` : ""}
                        ${item.imageUrl && !isRich ? `<span>📷</span>` : ""}
                    </div>
                    ${item.recordType === "document" && links[0] ? `
                        <a href="${escapeHtml(safeHref(links[0].url))}" target="_blank" rel="noopener noreferrer" class="text-sky-600 dark:text-sky-400 hover:underline">Open ↗</a>
                    ` : ""}
                </div>
            </div>

            ${showMicroBar ? `
                <div class="wk-card-micro-bar" title="Progress: ${pct}%">
                    <div class="wk-card-micro-fill ${pct >= 100 ? "is-complete" : ""}" style="width:${Math.min(100, pct)}%;"></div>
                </div>
            ` : ""}
        </article>
    `;
}

// ============================================================================
// FILTER HELPER FOR ALL TABS
// ============================================================================

function filterHomeItems(list, { highlightId = "", checkAssignee = false, checkRoom = true } = {}) {
    const q = homeStore.searchTerm.trim().toLowerCase();
    const effectivePerson = state.activeProfileId !== "all" && homeStore.assigneeFilter === "all"
        ? state.activeProfileId
        : homeStore.assigneeFilter;

    return list.filter((item) => {
        if (highlightId && (item.id === highlightId || item._legacyExtrasId === highlightId)) return true;
        if (checkAssignee && effectivePerson !== "all" && item.assignedTo !== effectivePerson && item.assignedTo !== "all") return false;
        if (checkRoom && homeStore.roomFilter !== "all" && (item.room || "Whole House") !== homeStore.roomFilter) return false;
        if (homeStore.labelFilter !== "all" && !(item.labels || []).includes(homeStore.labelFilter)) return false;
        if (q) {
            const hay = `${item.title || ""} ${item.name || ""} ${item.vehicleName || ""} ${item.mileage || ""} ${item.room || ""} ${item.vendor || ""} ${item.brand || ""} ${item.model || ""} ${item.notes || ""} ${item.accountNo || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });
}

// ============================================================================
// TAB 1: CHORES & CLEANING STUDIO (CUSTOM BOARDS + DRAG-AND-DROP + HELPERS)
// ============================================================================

function renderChoresStudioTab(chores, highlightId = "") {
    const todayISO = getTodayISO();
    const boards = getBoardsForScope("chores");
    const validIds = new Set(boards.map((b) => b.id));
    const activeBoard = boards.find((b) => b.id === homeStore.activeChoreBoardId) || boards[0];

    const boardScoped = chores.filter((c) => resolveItemBoardId(c, validIds) === activeBoard.id);
    const filtered = filterHomeItems(boardScoped, { highlightId, checkAssignee: true, checkRoom: true })
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    const scoreboard = (state.profiles || [])
        .filter((p) => p.relationship !== "pet" && !(p.lifeStages || []).includes("pet"))
        .map((p) => {
            const assigned = chores.filter((c) => c.assignedTo === p.id);
            const completions = assigned.reduce((sum, c) => sum + (Number(c.completionCount) || (c.completed ? 1 : 0)), 0);
            const pending = assigned.filter((c) => !c.completed).length;
            return { profile: p, completions, pending };
        });

    const cols = activeBoard.lists || CHORE_BOARD_COLS;

    const boardHtml = homeStore.choreViewMode === "board"
        ? `
            <div class="wk-board-scroll">
                ${cols.map((col) => {
                    const colItems = filtered.filter((c) => resolveChoreColumnId(c, todayISO, activeBoard) === col.id);
                    return `
                        <section
                            class="wk-list-col rounded-3xl p-3 flex flex-col gap-2.5"
                            data-home-drop-col="${escapeHtml(col.id)}"
                            data-home-drop-kind="chore"
                            data-home-drop-custom="${activeBoard.isDefault ? "0" : "1"}"
                            data-home-drop-label="${escapeHtml(col.label)}"
                            style="--list-bg-light:${col.light}; --list-bg-dark:${col.dark};"
                        >
                            <div class="flex items-center justify-between gap-2 px-1 pb-1">
                                <div class="flex items-center gap-1.5 min-w-0">
                                    <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background:${col.accent};"></span>
                                    <h3 class="font-display font-extrabold text-xs sm:text-sm truncate">${col.icon} ${escapeHtml(col.label)}</h3>
                                </div>
                                <span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full subtle-card">${colItems.length}</span>
                            </div>

                            <div class="space-y-2.5 min-h-[64px]">
                                ${colItems.length === 0 ? `
                                    <div class="rounded-2xl border border-dashed app-border p-4 text-center text-[11px] muted-text">
                                        Drop chores here
                                    </div>
                                ` : colItems.map((c) => renderLuminousHomeCard(c, { draggable: true, colKind: "chore" })).join("")}
                            </div>

                            ${(!activeBoard.isDefault || (col.id !== "overdue" && col.id !== "done")) ? `
                                <button type="button" data-quick-add-home="chore" data-quick-col="${escapeHtml(col.id)}" data-quick-board="${escapeHtml(activeBoard.id)}" class="w-full py-1.5 rounded-xl text-[11px] font-bold muted-text hover:text-current hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer">
                                    + Add Chore
                                </button>
                            ` : ""}
                        </section>
                    `;
                }).join("")}
            </div>
        `
        : (filtered.length === 0
            ? `<div class="surface-card rounded-3xl p-10 text-center space-y-2"><div class="flex justify-center">${renderKawaiiIcon("sparkles", { size: "lg" })}</div><p class="font-bold text-sm">No chores on "${escapeHtml(activeBoard.name)}"</p></div>`
            : `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">${filtered.map((c) => renderLuminousHomeCard(c)).join("")}</div>`
        );

    return `
        <div class="space-y-4">
            ${boardHtml}

            ${scoreboard.length > 0 ? `
                <section class="surface-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-2">
                        ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                        <span class="text-xs font-extrabold uppercase tracking-wider muted-text">Household Helpers</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${scoreboard.map((row) => `
                            <button type="button" data-home-person-pick="${escapeHtml(row.profile.id)}" class="subtle-card pl-1.5 pr-3 py-1 rounded-full inline-flex items-center gap-2 text-xs hover:brightness-105 cursor-pointer ${homeStore.assigneeFilter === row.profile.id ? "ring-2 ring-teal-400" : ""}">
                                ${renderAnimatedAvatar(row.profile.avatar, { size: "xs", photoUrl: row.profile.photoUrl || "", name: row.profile.name, interactive: false })}
                                <span class="font-bold">${escapeHtml(row.profile.name)}</span>
                                <span class="text-[10px] muted-text">${row.pending} open</span>
                                <span class="text-[10px] font-extrabold px-2 py-0.2 rounded-full app-pill">✓ ${row.completions}</span>
                            </button>
                        `).join("")}
                    </div>
                </section>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// TAB 2: MAINTENANCE, VEHICLES & HOME PROJECTS STUDIO (CUSTOM BOARDS + KANBAN)
// ============================================================================

function renderMaintenanceProjectsStudioTab(maintenance, projects, vehicles, highlightId = "") {
    const boards = getBoardsForScope("maintenance");
    const validIds = new Set(boards.map((b) => b.id));
    const activeBoard = boards.find((b) => b.id === homeStore.activeMaintBoardId) || boards[0];

    const combined = [...maintenance, ...projects, ...vehicles]
        .filter((it) => resolveItemBoardId(it, validIds) === activeBoard.id)
        .filter((it) => homeStore.maintTypeFilter === "all" || it.recordType === homeStore.maintTypeFilter);

    const filtered = filterHomeItems(combined, { highlightId, checkAssignee: true, checkRoom: true })
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    if (homeStore.maintViewMode === "grid") {
        return `
            <div class="space-y-3">
                <div class="flex flex-wrap justify-end gap-2">
                    <button type="button" data-quick-add-home="vehicle" data-quick-board="${escapeHtml(activeBoard.id)}" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">🚗 + Vehicle</button>
                    <button type="button" data-quick-add-home="maintenance" data-quick-board="${escapeHtml(activeBoard.id)}" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">🔧 + Maintenance</button>
                    <button type="button" data-quick-add-home="project" data-quick-board="${escapeHtml(activeBoard.id)}" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">🏡 + Project</button>
                </div>
                ${filtered.length === 0 ? `
                    <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                        <div class="text-4xl">🏡</div>
                        <p class="font-display font-bold text-base">No items on "${escapeHtml(activeBoard.name)}"</p>
                        <p class="text-xs muted-text">Track home repairs, oil changes, tire rotations, patio builds, painting rooms, and vendor quotes in one Kanban studio.</p>
                    </div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${filtered.map((it) => renderLuminousHomeCard(it)).join("")}
                    </div>
                `}
            </div>
        `;
    }

    const cols = activeBoard.lists || MAINT_BOARD_COLS;

    return `
        <div class="wk-board-scroll">
            ${cols.map((col) => {
                const colItems = filtered.filter((it) => resolveMaintColumnId(it, activeBoard) === col.id);
                return `
                    <section
                        class="wk-list-col rounded-3xl p-3 flex flex-col gap-2.5"
                        data-home-drop-col="${escapeHtml(col.id)}"
                        data-home-drop-kind="maint"
                        data-home-drop-custom="${activeBoard.isDefault ? "0" : "1"}"
                        data-home-drop-label="${escapeHtml(col.label)}"
                        style="--list-bg-light:${col.light}; --list-bg-dark:${col.dark};"
                    >
                        <div class="flex items-center justify-between gap-2 px-1 pb-1">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background:${col.accent};"></span>
                                <h3 class="font-display font-extrabold text-xs sm:text-sm truncate">${col.icon} ${escapeHtml(col.label)}</h3>
                            </div>
                            <span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full subtle-card">${colItems.length}</span>
                        </div>

                        <div class="space-y-2.5 min-h-[72px]">
                            ${colItems.length === 0 ? `
                                <div class="rounded-2xl border border-dashed app-border p-4 text-center text-[11px] muted-text">
                                    Drag cards here
                                </div>
                            ` : colItems.map((it) => renderLuminousHomeCard(it, { draggable: true, colKind: "maint" })).join("")}
                        </div>

                        <div class="flex gap-1 pt-0.5">
                            <button type="button" data-quick-add-home="maintenance" data-quick-col="${escapeHtml(col.id)}" data-quick-board="${escapeHtml(activeBoard.id)}" class="flex-1 py-1.5 rounded-xl text-[10px] font-bold muted-text hover:text-current hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer">
                                + Maint
                            </button>
                            <button type="button" data-quick-add-home="vehicle" data-quick-col="${escapeHtml(col.id)}" data-quick-board="${escapeHtml(activeBoard.id)}" class="flex-1 py-1.5 rounded-xl text-[10px] font-bold muted-text hover:text-current hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer">
                                + Car
                            </button>
                            <button type="button" data-quick-add-home="project" data-quick-col="${escapeHtml(col.id)}" data-quick-board="${escapeHtml(activeBoard.id)}" class="flex-1 py-1.5 rounded-xl text-[10px] font-bold muted-text hover:text-current hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer">
                                + Project
                            </button>
                        </div>
                    </section>
                `;
            }).join("")}
        </div>
    `;
}

// ============================================================================
// TAB 3: APPLIANCES, WARRANTIES & HOME INVENTORY STUDIO
// ============================================================================

function renderAppliancesInventoryStudioTab(appliances, inventory) {
    const filteredApp = filterHomeItems(appliances, { checkAssignee: false, checkRoom: false });
    const filteredInv = filterHomeItems(inventory, { checkAssignee: false, checkRoom: true });

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-4 sm:p-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-extrabold text-base sm:text-lg">🔌 Appliances &amp; Warranty Registry (${filteredApp.length})</h2>
                        <p class="text-xs muted-text">Warranty expiration dates auto-sync to Calendar &amp; Alerts 30 days ahead. Click any card to attach receipt photos or serial stickers.</p>
                    </div>
                    <button type="button" data-quick-add-home="appliance" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">+ Add Appliance</button>
                </div>

                ${filteredApp.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No appliances recorded yet (e.g., Fridge, Washer, AC Unit, Water Heater).</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${filteredApp.map((a) => renderLuminousHomeCard(a)).join("")}
                    </div>
                `}
            </section>

            <section class="surface-card rounded-3xl p-4 sm:p-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-extrabold text-base sm:text-lg">📦 Home Inventory (${filteredInv.length})</h2>
                        <p class="text-xs muted-text">Catalog furniture, electronics, tools, and valuables by room for insurance and moving.</p>
                    </div>
                    <button type="button" data-quick-add-home="inventory" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">+ Add Item</button>
                </div>

                ${filteredInv.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No inventory items match the current room or filter.</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${filteredInv.map((it) => renderLuminousHomeCard(it)).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 4: UTILITIES, HOME SUPPLIES & IMPORTANT DOCUMENTS STUDIO
// ============================================================================

function renderUtilitiesDocsStudioTab(utilities, homeDocs) {
    const filteredUtils = filterHomeItems(utilities, { checkAssignee: false, checkRoom: false });
    const filteredDocs = filterHomeItems(homeDocs, { checkAssignee: false, checkRoom: false });

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                    ${renderProductIcon("cleaning", { size: "sm" })}
                    <div class="min-w-0">
                        <h2 class="font-display font-extrabold text-sm">Quick Add Household Supplies to Shared Shopping List</h2>
                        <p class="text-[11px] muted-text truncate">Paper towels, dish soap, air filters, batteries—adds straight to Meals → Groceries.</p>
                    </div>
                </div>
                <form id="home-quick-supply-form" class="flex gap-2 w-full sm:w-auto sm:min-w-[300px]">
                    <input name="supplyName" required class="app-input flex-1 px-3.5 py-2 rounded-full text-xs" placeholder="e.g., Dish soap, trash bags...">
                    <button type="submit" class="btn-primary px-4 rounded-full text-xs font-bold whitespace-nowrap">+ Add</button>
                </form>
            </section>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <section class="surface-card rounded-3xl p-4 sm:p-5 lg:col-span-6 space-y-3.5">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <h2 class="font-display font-extrabold text-base">⚡ Utility Bills &amp; Providers (${filteredUtils.length})</h2>
                            <p class="text-[11px] muted-text">Due dates sync automatically with Calendar.</p>
                        </div>
                        <button type="button" data-quick-add-home="utility" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Utility</button>
                    </div>
                    ${filteredUtils.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">Store electricity, water, gas, trash, and internet accounts here.</div>
                    ` : `
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            ${filteredUtils.map((u) => renderLuminousHomeCard(u)).join("")}
                        </div>
                    `}
                </section>

                <section class="surface-card rounded-3xl p-4 sm:p-5 lg:col-span-6 space-y-3.5">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <h2 class="font-display font-extrabold text-base">📄 Important Home Documents (${filteredDocs.length})</h2>
                            <p class="text-[11px] muted-text">Leases, home insurance, HOA rules, Wi-Fi &amp; manuals.</p>
                        </div>
                        <button type="button" data-quick-add-home="document" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Document</button>
                    </div>
                    ${filteredDocs.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">No household documents saved yet.</div>
                    ` : `
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            ${filteredDocs.map((d) => renderLuminousHomeCard(d)).join("")}
                        </div>
                    `}
                </section>
            </div>
        </div>
    `;
}

// ============================================================================
// 2-COLUMN HOME STUDIO MODAL (ALL 8 RECORD TYPES + VEHICLE + BOARD MOVER)
// ============================================================================

export function openHomeStudioModal(itemObj, { onSaved = null } = {}) {
    if (!itemObj) return;
    const canDelete = isAdultOrCaregiver();

    let liveItem = {
        ...itemObj,
        title: String(itemObj.title || itemObj.name || ""),
        recordType: String(itemObj.recordType || "chore"),
        room: String(itemObj.room || (itemObj.recordType === "vehicle" ? "Garage" : "Whole House")),
        boardId: String(itemObj.boardId || "default"),
        listId: String(itemObj.listId || ""),
        assignedTo: String(itemObj.assignedTo || "all"),
        frequency: String(itemObj.frequency || "once"),
        startDate: String(itemObj.startDate || ""),
        dueDate: String(itemObj.dueDate || ""),
        status: String(itemObj.status || (itemObj.completed ? "done" : "planned")),
        progress: Number(itemObj.progress) || 0,
        completed: Boolean(itemObj.completed),
        vehicleName: String(itemObj.vehicleName || ""),
        mileage: String(itemObj.mileage || ""),
        vendor: String(itemObj.vendor || ""),
        cost: Number(itemObj.cost) || 0,
        budget: Number(itemObj.budget) || 0,
        brand: String(itemObj.brand || ""),
        model: String(itemObj.model || ""),
        serial: String(itemObj.serial || ""),
        purchaseDate: String(itemObj.purchaseDate || ""),
        warrantyExpiry: String(itemObj.warrantyExpiry || ""),
        quantity: Number(itemObj.quantity) || 1,
        value: Number(itemObj.value) || 0,
        accountNo: String(itemObj.accountNo || ""),
        notes: String(itemObj.notes || ""),
        imageUrl: String(itemObj.imageUrl || ""),
        coverColor: String(itemObj.coverColor || ""),
        coverPattern: String(itemObj.coverPattern || "none"),
        coverMode: itemObj.coverMode === "full" ? "full" : "banner",
        labels: Array.isArray(itemObj.labels) ? [...itemObj.labels] : [],
        checklist: normalizeHomeChecklist(itemObj),
        links: normalizeHomeLinks(itemObj),
        comments: Array.isArray(itemObj.comments) ? itemObj.comments.map((c) => ({ ...c })) : []
    };

    let openPanel = ""; // "" | "cover" | "details" | "dates" | "labels" | "assignee" | "templates" | "photo" | "link"
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";
    let newLabelColor = "#f97316";

    const persistItem = async (extraPatch = {}) => {
        if (!state.householdId) return;
        const payload = {
            title: liveItem.title,
            recordType: liveItem.recordType,
            room: liveItem.room,
            boardId: liveItem.boardId,
            listId: liveItem.listId,
            assignedTo: liveItem.assignedTo,
            frequency: liveItem.frequency,
            startDate: liveItem.startDate,
            dueDate: liveItem.dueDate,
            status: liveItem.status,
            progress: liveItem.progress,
            completed: liveItem.completed,
            vehicleName: liveItem.vehicleName,
            mileage: liveItem.mileage,
            vendor: liveItem.vendor,
            cost: liveItem.cost,
            budget: liveItem.budget,
            brand: liveItem.brand,
            model: liveItem.model,
            serial: liveItem.serial,
            purchaseDate: liveItem.purchaseDate,
            warrantyExpiry: liveItem.warrantyExpiry,
            quantity: liveItem.quantity,
            value: liveItem.value,
            accountNo: liveItem.accountNo,
            notes: liveItem.notes,
            imageUrl: liveItem.imageUrl,
            coverColor: liveItem.coverColor,
            coverPattern: liveItem.coverPattern,
            coverMode: liveItem.coverMode,
            labels: liveItem.labels,
            checklist: liveItem.checklist,
            links: liveItem.links,
            url: liveItem.links[0]?.url || "",
            comments: liveItem.comments,
            ...extraPatch
        };
        liveItem = await ensureHomeItemInPrimaryCollection(liveItem, payload);
        if (typeof onSaved === "function") onSaved();
    };

    const renderBody = (bodyEl) => {
        const meta = getRecordMeta(liveItem.recordType);
        const cover = resolveHomeCoverVisual(liveItem);
        const allLabels = getHomeLabelsCatalog();
        const activeLabels = liveItem.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const assignee = getProfileById(liveItem.assignedTo);
        const clTotal = liveItem.checklist.length;
        const clDone = liveItem.checklist.filter((c) => c.done).length;
        const clPct = clTotal > 0 ? Math.round((clDone / clTotal) * 100) : liveItem.progress;
        const canCheck = ["chore", "maintenance", "project", "vehicle"].includes(liveItem.recordType);
        const showStagePicker = ["maintenance", "project", "vehicle"].includes(liveItem.recordType);
        const boardScope = liveItem.recordType === "chore"
            ? "chores"
            : (showStagePicker ? "maintenance" : "");
        const scopeBoards = boardScope ? getBoardsForScope(boardScope) : [];
        const customHex = /^#[0-9a-f]{6}$/i.test(liveItem.coverColor) ? liveItem.coverColor : cover.accent;
        const safeEditHex = /^#[0-9a-f]{6}$/i.test(editingLabelColor) ? editingLabelColor : "#6366f1";
        const safeNewHex = /^#[0-9a-f]{6}$/i.test(newLabelColor) ? newLabelColor : "#f97316";
        const rerender = () => renderBody(bodyEl);

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <!-- Cover Hero -->
                <div class="wk-cd-cover-hero ${cover.patternCls} -mx-1 -mt-1" style="background:${escapeHtml(cover.css)};">
                    <span class="wk-session-countdown-pill">
                        ${meta.icon} ${escapeHtml(meta.label)}${liveItem.recordType === "vehicle" && liveItem.vehicleName ? ` • ${escapeHtml(liveItem.vehicleName)}` : (liveItem.room ? ` • ${escapeHtml(liveItem.room)}` : "")}
                    </span>
                    <button type="button" data-hs-panel="cover" class="px-2.5 py-1 rounded-full bg-black/30 hover:bg-black/45 text-white text-[10px] font-extrabold backdrop-blur-sm cursor-pointer">
                        🎨 Edit Cover
                    </button>
                </div>

                <!-- Top Bar -->
                <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${canCheck ? `
                            <button type="button" id="hs-toggle-done" class="px-3 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer ${liveItem.completed ? "btn-primary" : "btn-secondary"}">
                                ${liveItem.completed ? "✓ Completed" : "○ Mark Complete"}
                            </button>
                        ` : ""}
                        ${showStagePicker ? `
                            <select id="hs-stage-sel" class="app-input px-2.5 py-1.5 rounded-full text-[11px] font-bold">
                                ${MAINT_BOARD_COLS.map((c) => `<option value="${c.id}" ${resolveMaintColumnId(liveItem) === c.id ? "selected" : ""}>${c.icon} ${escapeHtml(c.label)}</option>`).join("")}
                            </select>
                        ` : ""}
                        <button type="button" data-hs-panel="cover" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "cover" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🎨 Cover</button>
                    </div>
                    ${canDelete ? `<button type="button" id="hs-del-item" class="btn-danger px-2.5 py-1.5 rounded-full text-[11px] font-bold" title="Delete home item">🗑 Delete</button>` : ""}
                </div>

                <!-- Cover Studio Drawer -->
                ${openPanel === "cover" ? `
                    <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-extrabold">🎨 Card Cover Studio</span>
                            <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                        </div>
                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">16 Luminous Gradients</p>
                            <div class="grid grid-cols-4 sm:grid-cols-9 gap-1.5">
                                <button type="button" data-hs-cover="" class="h-8 rounded-xl border text-[10px] font-bold btn-secondary ${!liveItem.coverColor ? "ring-2 ring-teal-400" : ""}">Auto</button>
                                ${CARD_COVER_PRESETS.map((cp) => `
                                    <button type="button" data-hs-cover="${cp.id}" title="${escapeHtml(cp.label)}" class="h-8 rounded-xl border-2 cursor-pointer transition-transform hover:scale-105 ${liveItem.coverColor === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}" style="background:${cp.css};"></button>
                                `).join("")}
                            </div>
                        </div>
                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">20 Solid Colors &amp; Custom Wheel</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                                ${COLOR_SWATCHES.map((hex) => `
                                    <button type="button" data-hs-cover="${hex}" class="w-5 h-5 rounded-full border-2 cursor-pointer ${liveItem.coverColor === hex ? "border-white ring-2 ring-teal-400 scale-110" : "border-white/40"}" style="background:${hex};"></button>
                                `).join("")}
                                <label class="wk-color-wheel-wrap"><input type="color" id="hs-custom-cover" value="${escapeHtml(customHex)}"><span>Custom</span></label>
                            </div>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t app-border">
                            <div class="space-y-1">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">8 Pattern Overlays</span>
                                <div class="flex flex-wrap gap-1">
                                    ${CARD_COVER_PATTERNS.map((pat) => `
                                        <button type="button" data-hs-pattern="${pat.id}" class="px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${liveItem.coverPattern === pat.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(pat.label)}</button>
                                    `).join("")}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Card Display Style</span>
                                <div class="flex flex-wrap gap-1">
                                    <button type="button" data-hs-mode="banner" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveItem.coverMode === "banner" ? "btn-primary" : "btn-secondary"}">Top Banner</button>
                                    <button type="button" data-hs-mode="full" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveItem.coverMode === "full" ? "btn-primary" : "btn-secondary"}">✨ Full Tinted Glass</button>
                                </div>
                            </div>
                        </div>
                    </div>
                ` : ""}

                <!-- 2-Column Studio Body -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <!-- Left Column (7 cols) -->
                    <div class="lg:col-span-7 space-y-4">
                        <div class="flex items-center gap-2">
                            <span class="text-2xl flex-shrink-0">${meta.icon}</span>
                            <input id="hs-title-inp" value="${escapeHtml(liveItem.title)}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none" placeholder="Item title...">
                        </div>

                        <!-- Quick-Action Drawers -->
                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-hs-panel="details" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "details" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">📋 Details</button>
                            ${["chore", "maintenance", "project", "vehicle", "utility", "appliance"].includes(liveItem.recordType) ? `
                                <button type="button" data-hs-panel="dates" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "dates" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🕒 Dates</button>
                            ` : ""}
                            <button type="button" data-hs-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            ${canCheck ? `
                                <button type="button" data-hs-panel="assignee" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "assignee" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">👥 Assign</button>
                                <button type="button" data-hs-panel="templates" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "templates" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">☑️ Templates</button>
                            ` : ""}
                            <button type="button" data-hs-panel="photo" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "photo" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">📷 Photo</button>
                            <button type="button" data-hs-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 Link</button>
                        </div>

                        <!-- Meta Chips Summary -->
                        <div class="flex flex-wrap items-center gap-2 text-xs">
                            ${activeLabels.map((lb) => `<button type="button" data-hs-panel="labels" class="wk-label-pill !text-[10px] !py-0.5 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                            ${assignee ? `
                                <button type="button" data-hs-panel="assignee" class="subtle-card pl-1 pr-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                    ${renderAnimatedAvatar(assignee.avatar, { size: "xs", photoUrl: assignee.photoUrl || "", name: assignee.name, interactive: false })}
                                    <span>${escapeHtml(assignee.name)}</span>
                                </button>
                            ` : ""}
                            ${liveItem.vehicleName ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-bold">🚗 ${escapeHtml(liveItem.vehicleName)}${liveItem.mileage ? ` • ${escapeHtml(liveItem.mileage)} mi` : ""}</span>` : ""}
                            ${liveItem.startDate ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-bold">🗓️ Start ${escapeHtml(formatDateShort(liveItem.startDate))}</span>` : ""}
                            ${liveItem.dueDate ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-bold">📅 Due ${escapeHtml(formatDateShort(liveItem.dueDate))}${liveItem.frequency && liveItem.frequency !== "once" ? ` • 🔁 ${escapeHtml(liveItem.frequency)}` : ""}</span>` : ""}
                            ${liveItem.warrantyExpiry ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-bold">🛡️ Warranty: ${escapeHtml(formatDateShort(liveItem.warrantyExpiry))}</span>` : ""}
                            ${liveItem.vendor ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-bold">${liveItem.recordType === "vehicle" ? renderLocationLinkHtml(liveItem.vendor) : `👷 ${escapeHtml(liveItem.vendor)}`}</span>` : ""}
                            ${liveItem.budget > 0 ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold">💰 Budget ${formatCurrency(liveItem.budget)}</span>` : ""}
                            ${liveItem.cost > 0 ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold">💵 ${formatCurrency(liveItem.cost)}${liveItem.recordType === "utility" ? "/mo" : ""}</span>` : ""}
                            ${liveItem.brand || liveItem.model ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[11px] font-bold">${escapeHtml([liveItem.brand, liveItem.model].filter(Boolean).join(" • "))}</span>` : ""}
                            ${liveItem.serial ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[10.5px] font-mono">S/N: ${escapeHtml(liveItem.serial)}</span>` : ""}
                            ${liveItem.accountNo ? `<span class="subtle-card px-2.5 py-0.5 rounded-full text-[10.5px] font-mono">Acct: ${escapeHtml(liveItem.accountNo)}</span>` : ""}
                        </div>

                        <!-- DRAWER: DETAILS (TAILORED TO ALL 8 TYPES + BOARD MOVER) -->
                        ${openPanel === "details" ? `
                            <form id="hs-details-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📋 Edit ${escapeHtml(meta.label)} Details</span>
                                    <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>

                                ${scopeBoards.length > 1 ? `
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Board</label>
                                        <select name="boardId" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-bold">
                                            ${scopeBoards.map((b) => `<option value="${escapeHtml(b.id)}" ${liveItem.boardId === b.id ? "selected" : ""}>${escapeHtml(b.icon)} ${escapeHtml(b.name)}</option>`).join("")}
                                        </select>
                                    </div>
                                ` : ""}

                                ${liveItem.recordType === "vehicle" ? `
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div>
                                            <label class="block text-[10px] muted-text mb-0.5">Vehicle (Year / Make / Model)</label>
                                            <input name="vehicleName" value="${escapeHtml(liveItem.vehicleName)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., 2024 Honda CR-V">
                                        </div>
                                        <div>
                                            <label class="block text-[10px] muted-text mb-0.5">Mileage</label>
                                            <input name="mileage" value="${escapeHtml(liveItem.mileage)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., 32,500">
                                        </div>
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div>
                                            <label class="block text-[10px] muted-text mb-0.5">Mechanic / Dealership</label>
                                            <input name="vendor" value="${escapeHtml(liveItem.vendor)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="Shop name or address">
                                        </div>
                                        <div>
                                            <label class="block text-[10px] muted-text mb-0.5">Service Cost ($)</label>
                                            <input type="number" min="0" step="0.01" name="cost" value="${liveItem.cost || ""}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="0.00">
                                        </div>
                                    </div>
                                ` : `
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div>
                                            <label class="block text-[10px] muted-text mb-0.5">Room / Area</label>
                                            <select name="room" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                                ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${liveItem.room === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                                            </select>
                                        </div>
                                        ${liveItem.recordType === "project" ? `
                                            <div>
                                                <label class="block text-[10px] muted-text mb-0.5">Budget ($)</label>
                                                <input type="number" min="0" step="1" name="budget" value="${liveItem.budget || ""}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="0">
                                            </div>
                                        ` : liveItem.recordType === "maintenance" || liveItem.recordType === "utility" ? `
                                            <div>
                                                <label class="block text-[10px] muted-text mb-0.5">${liveItem.recordType === "utility" ? "Avg Monthly ($)" : "Cost ($)"}</label>
                                                <input type="number" min="0" step="0.01" name="cost" value="${liveItem.cost || ""}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="0.00">
                                            </div>
                                        ` : liveItem.recordType === "inventory" ? `
                                            <div class="grid grid-cols-2 gap-1.5">
                                                <div><label class="block text-[10px] muted-text mb-0.5">Qty</label><input type="number" min="1" name="quantity" value="${liveItem.quantity}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                                <div><label class="block text-[10px] muted-text mb-0.5">Est. Value ($)</label><input type="number" min="0" step="1" name="value" value="${liveItem.value || ""}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                            </div>
                                        ` : `<div></div>`}
                                    </div>
                                `}

                                ${(liveItem.recordType === "maintenance" || liveItem.recordType === "utility" || liveItem.recordType === "project") ? `
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <input name="vendor" value="${escapeHtml(liveItem.vendor)}" class="app-input px-3 py-1.5 rounded-xl text-xs" placeholder="${liveItem.recordType === "utility" ? "Provider Name" : "Contractor / Vendor / DIY"}">
                                        ${liveItem.recordType === "utility" ? `<input name="accountNo" value="${escapeHtml(liveItem.accountNo)}" class="app-input px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="Account #">` : ""}
                                    </div>
                                ` : ""}

                                ${liveItem.recordType === "appliance" ? `
                                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <input name="brand" value="${escapeHtml(liveItem.brand)}" class="app-input px-2.5 py-1.5 rounded-xl text-xs" placeholder="Brand">
                                        <input name="model" value="${escapeHtml(liveItem.model)}" class="app-input px-2.5 py-1.5 rounded-xl text-xs" placeholder="Model #">
                                        <input name="serial" value="${escapeHtml(liveItem.serial)}" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-mono" placeholder="Serial #">
                                    </div>
                                ` : ""}

                                <textarea name="notes" rows="2" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="Specs, oil grade, filter size, measurements, policy info...">${escapeHtml(liveItem.notes)}</textarea>
                                <div class="flex justify-end gap-2">
                                    <button type="button" data-hs-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Details</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- DRAWER: DATES & FREQUENCY -->
                        ${openPanel === "dates" ? `
                            <form id="hs-dates-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🕒 Schedule &amp; Calendar Sync Dates</span>
                                    <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                ${liveItem.recordType === "appliance" ? `
                                    <div class="grid grid-cols-2 gap-2">
                                        <div><label class="block text-[10px] muted-text mb-0.5">Purchase Date</label><input type="date" name="purchaseDate" value="${escapeHtml(liveItem.purchaseDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                        <div><label class="block text-[10px] muted-text mb-0.5">Warranty Expiry</label><input type="date" name="warrantyExpiry" value="${escapeHtml(liveItem.warrantyExpiry)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                    </div>
                                ` : liveItem.recordType === "vehicle" ? `
                                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <div><label class="block text-[10px] muted-text mb-0.5">Start / Service Date</label><input type="date" name="startDate" value="${escapeHtml(liveItem.startDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                        <div><label class="block text-[10px] muted-text mb-0.5">Next Due / Renewal</label><input type="date" name="dueDate" value="${escapeHtml(liveItem.dueDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                        <div>
                                            <label class="block text-[10px] muted-text mb-0.5">Repeat</label>
                                            <select name="frequency" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                                ${FREQUENCIES.map((f) => `<option value="${f.id}" ${liveItem.frequency === f.id ? "selected" : ""}>${f.label}</option>`).join("")}
                                            </select>
                                        </div>
                                    </div>
                                ` : `
                                    <div class="grid grid-cols-2 gap-2">
                                        <div><label class="block text-[10px] muted-text mb-0.5">Due / Target Date</label><input type="date" name="dueDate" value="${escapeHtml(liveItem.dueDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                        <div>
                                            <label class="block text-[10px] muted-text mb-0.5">Repeat Schedule</label>
                                            <select name="frequency" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                                ${FREQUENCIES.map((f) => `<option value="${f.id}" ${liveItem.frequency === f.id ? "selected" : ""}>${f.label}</option>`).join("")}
                                            </select>
                                        </div>
                                    </div>
                                `}
                                <div class="flex justify-end gap-2">
                                    <button type="button" data-hs-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Dates</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- DRAWER: LABELS (20 COLORS + WHEEL) -->
                        ${openPanel === "labels" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🏷️ Home Labels (20 Colors + Custom Wheel)</span>
                                    <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="space-y-1.5 max-h-44 overflow-y-auto custom-scroll pr-0.5">
                                    ${allLabels.map((lb) => {
                                        const on = liveItem.labels.includes(lb.id);
                                        if (editingLabelId === lb.id) {
                                            return `
                                                <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-teal-400/50 space-y-2">
                                                    <div class="flex gap-1.5">
                                                        <input id="hs-edit-lbl-name" value="${escapeHtml(lb.label)}" class="app-input flex-1 px-2.5 py-1 rounded-lg text-xs font-bold">
                                                        <button type="button" id="hs-edit-lbl-save" class="btn-primary px-3 py-1 rounded-lg text-[11px] font-bold">Save</button>
                                                        <button type="button" id="hs-edit-lbl-cancel" class="btn-secondary px-2 py-1 rounded-lg text-[11px]">✕</button>
                                                    </div>
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        ${COLOR_SWATCHES.map((hex) => `<button type="button" data-hs-edit-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${editingLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                                        <label class="wk-color-wheel-wrap"><input type="color" id="hs-edit-lbl-wheel" value="${escapeHtml(safeEditHex)}"><span>Custom</span></label>
                                                    </div>
                                                </div>
                                            `;
                                        }
                                        return `
                                            <div class="flex items-center gap-1.5">
                                                <button type="button" data-hs-toggle-label="${escapeHtml(lb.id)}" class="flex-1 text-left px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center justify-between cursor-pointer ${on ? "ring-2 ring-white/90" : "opacity-80 hover:opacity-100"}" style="background:${escapeHtml(lb.color)};">
                                                    <span>${escapeHtml(lb.label)}</span>
                                                    <span>${on ? "✓" : ""}</span>
                                                </button>
                                                <button type="button" class="hs-start-edit-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                <button type="button" class="hs-del-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                            </div>
                                        `;
                                    }).join("")}
                                </div>
                                <div class="pt-2 border-t app-border space-y-2">
                                    <div class="flex gap-1.5">
                                        <input id="hs-new-lbl-name" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Create new label...">
                                        <button type="button" id="hs-create-lbl-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold">+ Create</button>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        ${COLOR_SWATCHES.map((hex) => `<button type="button" data-hs-new-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${newLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                        <label class="wk-color-wheel-wrap"><input type="color" id="hs-new-lbl-wheel" value="${escapeHtml(safeNewHex)}"><span>Custom</span></label>
                                    </div>
                                </div>
                            </div>
                        ` : ""}

                        <!-- DRAWER: ASSIGNEE -->
                        ${openPanel === "assignee" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">👥 Assign Family Member</span>
                                    <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    <button type="button" data-hs-assign="all" class="px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${liveItem.assignedTo === "all" ? "btn-primary" : "btn-secondary"}">🏡 Anyone</button>
                                    ${(state.profiles || []).filter((p) => p.relationship !== "pet").map((p) => `
                                        <button type="button" data-hs-assign="${escapeHtml(p.id)}" class="pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${liveItem.assignedTo === p.id ? "bg-teal-500/20 border-teal-400 text-teal-700 dark:text-teal-200" : "subtle-card"}">
                                            ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                            <span>${escapeHtml(p.name)}</span>
                                        </button>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}

                        <!-- DRAWER: 1-CLICK TEMPLATES -->
                        ${openPanel === "templates" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">☑️ 1-Click Home &amp; Vehicle Checklists</span>
                                    <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    ${HOME_CHECKLIST_TEMPLATES.map((tpl) => `
                                        <button type="button" data-hs-tpl="${tpl.id}" class="wk-agenda-tpl-chip"><span>${tpl.icon}</span><span>${escapeHtml(tpl.label)}</span></button>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}

                        <!-- DRAWER: PHOTO / RECEIPT -->
                        ${openPanel === "photo" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📷 Photo, Receipt or Serial Sticker</span>
                                    <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="flex flex-wrap gap-2">
                                    <label class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                                        <span>📷 Choose Photo</span>
                                        <input type="file" id="hs-photo-file" accept="image/*" class="hidden">
                                    </label>
                                    ${liveItem.imageUrl ? `<button type="button" id="hs-clear-photo" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Remove Photo</button>` : ""}
                                </div>
                                <form id="hs-photo-url-form" class="flex gap-1.5">
                                    <input name="imageUrl" type="text" value="${escapeHtml(liveItem.imageUrl.startsWith("data:") ? "" : liveItem.imageUrl)}" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Or paste photo URL (https://...)">
                                    <button type="submit" class="btn-secondary px-3.5 py-1.5 rounded-xl text-xs font-bold">Apply</button>
                                </form>
                            </div>
                        ` : ""}

                        <!-- DRAWER: URL LINK -->
                        ${openPanel === "link" ? `
                            <form id="hs-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🔗 Attach Link (Manual, Utility Portal, Quote, Receipt)</span>
                                    <button type="button" data-hs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                                <div class="flex gap-2">
                                    <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional)">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                                </div>
                            </form>
                        ` : ""}

                        ${liveItem.imageUrl ? `
                            <img src="${escapeHtml(liveItem.imageUrl)}" alt="Home item photo" class="w-full max-h-52 object-cover rounded-2xl border app-border">
                        ` : ""}

                        ${liveItem.recordType === "project" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-1.5">
                                <div class="flex justify-between text-xs font-extrabold">
                                    <span>📊 Project Progress</span>
                                    <span class="accent-gradient-text">${liveItem.progress}%</span>
                                </div>
                                <input type="range" id="hs-proj-slider" min="0" max="100" step="5" value="${liveItem.progress}" class="w-full accent-orange-500">
                            </div>
                        ` : ""}

                        <!-- Checklist Section -->
                        ${canCheck ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                                <div class="flex items-center justify-between gap-2">
                                    <h4 class="font-display font-extrabold text-xs sm:text-sm">☑️ Steps &amp; Checklist (${clDone}/${clTotal})</h4>
                                    <button type="button" data-hs-panel="templates" class="btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-bold">✨ Templates</button>
                                </div>
                                ${clTotal > 0 ? `
                                    <div class="flex items-center gap-2">
                                        <span class="text-[10.5px] font-mono font-extrabold muted-text w-8">${clPct}%</span>
                                        <div class="flex-1 h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                            <div class="h-full rounded-full wk-cl-shimmer-bar ${clPct >= 100 ? "is-complete" : ""}" style="width:${clPct}%;"></div>
                                        </div>
                                    </div>
                                    <div class="space-y-1.5">
                                        ${liveItem.checklist.map((ci) => `
                                            <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/55 dark:bg-black/20 text-xs">
                                                <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                                    <input type="checkbox" class="app-checkbox hs-cl-cb !w-4 !h-4 flex-shrink-0" data-cl-id="${escapeHtml(ci.id)}" ${ci.done ? "checked" : ""}>
                                                    <span class="break-words ${ci.done ? "line-through muted-text" : "font-semibold"}">${escapeHtml(ci.title)}</span>
                                                </label>
                                                <button type="button" class="hs-cl-rm text-xs muted-text hover:text-rose-500 px-1 cursor-pointer" data-cl-id="${escapeHtml(ci.id)}">✕</button>
                                            </div>
                                        `).join("")}
                                    </div>
                                ` : `<p class="text-xs muted-text">Add step-by-step subtasks below or use a 1-click Home/Vehicle Template.</p>`}
                                <form id="hs-cl-add-form" class="flex gap-1.5 pt-1">
                                    <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add step...">
                                    <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Add</button>
                                </form>
                            </div>
                        ` : ""}

                        ${liveItem.notes ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-1">
                                <div class="flex items-center justify-between">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">📝 Notes</span>
                                    <button type="button" data-hs-panel="details" class="text-[10.5px] font-bold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Edit</button>
                                </div>
                                <p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(liveItem.notes)}</p>
                            </div>
                        ` : ""}

                        ${liveItem.links.length > 0 ? `
                            <div class="space-y-1.5">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🔗 Links (${liveItem.links.length})</p>
                                ${liveItem.links.map((lk) => `
                                    <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                        <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate flex-1">🔗 ${escapeHtml(lk.title || lk.url)} ↗</a>
                                        <button type="button" class="hs-rm-link icon-btn w-6 h-6 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>
                                    </div>
                                `).join("")}
                            </div>
                        ` : ""}
                    </div>

                    <!-- Right Column (5 cols): Service History & Family Notes -->
                    <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-3.5">
                        <h4 class="font-display font-extrabold text-sm">💬 Service Log &amp; Family Notes (${liveItem.comments.length})</h4>

                        ${(liveItem.lastCompletedAt || Number(liveItem.completionCount) > 0) ? `
                            <div class="subtle-card px-3 py-2 rounded-2xl text-[11px] font-semibold secondary-text space-y-0.5">
                                ${Number(liveItem.completionCount) > 0 ? `<p>🏆 Completed ${liveItem.completionCount} time${liveItem.completionCount === 1 ? "" : "s"}</p>` : ""}
                                ${liveItem.lastCompletedAt ? `<p>✅ Last completed: ${escapeHtml(formatDateShort(String(liveItem.lastCompletedAt).slice(0, 10)))}</p>` : ""}
                            </div>
                        ` : ""}

                        <form id="hs-comment-form" class="space-y-2">
                            <textarea id="hs-comment-inp" rows="2" required class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Log repair visit, oil grade, contractor phone, or family note..."></textarea>
                            <div class="flex justify-end">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Post Update</button>
                            </div>
                        </form>

                        <div class="space-y-2.5 max-h-[340px] overflow-y-auto custom-scroll pr-1">
                            ${liveItem.comments.length === 0 ? `
                                <p class="text-xs muted-text text-center py-6 subtle-card rounded-2xl">Keep repair logs, part numbers, or family notes right here.</p>
                            ` : liveItem.comments.map((cm) => `
                                <div class="flex items-start gap-2.5 text-xs">
                                    ${renderAnimatedAvatar(cm.authorAvatar || "chibi-star", { size: "xs", photoUrl: cm.authorPhotoUrl || "", name: cm.authorName || "Family", interactive: false, className: "!w-7 !h-7 flex-shrink-0 mt-0.5" })}
                                    <div class="min-w-0 flex-1 space-y-1">
                                        <div class="flex items-center justify-between gap-1">
                                            <span class="font-extrabold">${escapeHtml(cm.authorName || "Family")}</span>
                                            ${cm.authorUid === state.userId ? `<button type="button" class="hs-cm-del text-[10px] text-rose-500 font-bold cursor-pointer" data-cm-id="${escapeHtml(cm.id)}">✕</button>` : ""}
                                        </div>
                                        <div class="subtle-card px-3 py-2 rounded-2xl whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(cm.text)}</div>
                                    </div>
                                </div>
                            `).join("")}
                        </div>
                    </div>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll("[data-hs-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.hsPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-hs-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });

        bodyEl.querySelector("#hs-toggle-done")?.addEventListener("click", async (e) => {
            await toggleHomeItemCompletion(liveItem, e.currentTarget);
            const refreshed = getCombinedHomeItems().find((x) => x.id === liveItem.id || (liveItem.migratedFromExtrasId && x.migratedFromExtrasId === liveItem.migratedFromExtrasId));
            if (refreshed) {
                liveItem = { ...liveItem, ...refreshed, checklist: normalizeHomeChecklist(refreshed), links: normalizeHomeLinks(refreshed) };
            } else {
                liveItem.completed = !liveItem.completed;
            }
            if (typeof onSaved === "function") onSaved();
            rerender();
        });

        bodyEl.querySelector("#hs-stage-sel")?.addEventListener("change", async (e) => {
            const st = e.target.value;
            liveItem.status = st;
            liveItem.completed = st === "done";
            if (st === "done") liveItem.progress = 100;
            else if (st === "in_progress" && (liveItem.progress === 0 || liveItem.progress === 100)) liveItem.progress = 40;
            else if (st === "waiting" && (liveItem.progress < 60 || liveItem.progress === 100)) liveItem.progress = 75;
            else if (st === "planned" && liveItem.progress === 100) liveItem.progress = 0;
            await persistItem();
            rerender();
        });

        bodyEl.querySelector("#hs-del-item")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete home record?", itemName: liveItem.title || "Home item" });
            if (!ok || !state.householdId) return;
            if (liveItem._legacyExtrasId) {
                await deleteDoc(householdDocRef(state.householdId, "extras", liveItem._legacyExtrasId));
            } else {
                await deleteDoc(householdDocRef(state.householdId, "home", liveItem.id));
            }
            closeModal();
            showToast("Removed home record.", "info");
            if (typeof onSaved === "function") onSaved();
        });

        const titleInp = bodyEl.querySelector("#hs-title-inp");
        const saveTitle = async () => {
            const nextT = String(titleInp?.value || "").trim();
            if (!nextT || nextT === liveItem.title) return;
            liveItem.title = nextT;
            await persistItem();
            showToast("Title updated!", "success");
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitle);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        bodyEl.querySelectorAll("[data-hs-cover]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveItem.coverColor = btn.dataset.hsCover || ""; await persistItem(); rerender(); });
        });
        bodyEl.querySelector("#hs-custom-cover")?.addEventListener("change", async (e) => {
            liveItem.coverColor = String(e.target.value || "").trim();
            await persistItem();
            rerender();
        });
        bodyEl.querySelectorAll("[data-hs-pattern]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveItem.coverPattern = btn.dataset.hsPattern || "none"; await persistItem(); rerender(); });
        });
        bodyEl.querySelectorAll("[data-hs-mode]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveItem.coverMode = btn.dataset.hsMode === "full" ? "full" : "banner"; await persistItem(); rerender(); });
        });

        bodyEl.querySelector("#hs-details-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            if (fd.has("boardId")) {
                const nextBid = String(fd.get("boardId") || "default");
                if (nextBid !== liveItem.boardId) {
                    liveItem.boardId = nextBid;
                    liveItem.listId = "";
                }
            }
            if (fd.has("room")) liveItem.room = String(fd.get("room") || liveItem.room);
            if (fd.has("vehicleName")) liveItem.vehicleName = String(fd.get("vehicleName") || "").trim();
            if (fd.has("mileage")) liveItem.mileage = String(fd.get("mileage") || "").trim();
            if (fd.has("budget")) liveItem.budget = Math.max(0, parseFloat(fd.get("budget")) || 0);
            if (fd.has("cost")) liveItem.cost = Math.max(0, parseFloat(fd.get("cost")) || 0);
            if (fd.has("vendor")) liveItem.vendor = String(fd.get("vendor") || "").trim();
            if (fd.has("accountNo")) liveItem.accountNo = String(fd.get("accountNo") || "").trim();
            if (fd.has("brand")) liveItem.brand = String(fd.get("brand") || "").trim();
            if (fd.has("model")) liveItem.model = String(fd.get("model") || "").trim();
            if (fd.has("serial")) liveItem.serial = String(fd.get("serial") || "").trim();
            if (fd.has("quantity")) liveItem.quantity = Math.max(1, parseInt(fd.get("quantity"), 10) || 1);
            if (fd.has("value")) liveItem.value = Math.max(0, parseFloat(fd.get("value")) || 0);
            liveItem.notes = String(fd.get("notes") || "").trim();
            openPanel = "";
            await persistItem();
            showToast("Details saved!", "success");
            rerender();
        });

        bodyEl.querySelector("#hs-dates-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            if (fd.has("purchaseDate")) liveItem.purchaseDate = String(fd.get("purchaseDate") || "");
            if (fd.has("warrantyExpiry")) liveItem.warrantyExpiry = String(fd.get("warrantyExpiry") || "");
            if (fd.has("startDate")) liveItem.startDate = String(fd.get("startDate") || "");
            if (fd.has("dueDate")) liveItem.dueDate = String(fd.get("dueDate") || "");
            if (fd.has("frequency")) liveItem.frequency = String(fd.get("frequency") || "once");
            openPanel = "";
            await persistItem();
            showToast("Dates synced with Calendar!", "success");
            rerender();
        });

        bodyEl.querySelectorAll("[data-hs-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.hsToggleLabel;
                liveItem.labels = liveItem.labels.includes(id)
                    ? liveItem.labels.filter((x) => x !== id)
                    : [...liveItem.labels, id];
                await persistItem();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".hs-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-hs-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.hsEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#hs-edit-lbl-wheel")?.addEventListener("change", (e) => { editingLabelColor = e.target.value || editingLabelColor; rerender(); });
        bodyEl.querySelector("#hs-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#hs-edit-lbl-save")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#hs-edit-lbl-name")?.value || "").trim();
            if (!name) return;
            await saveHomeLabelsCatalog(allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: name, color: editingLabelColor } : lb));
            editingLabelId = "";
            rerender();
        });
        bodyEl.querySelectorAll(".hs-del-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label });
                if (!ok) return;
                await saveHomeLabelsCatalog(allLabels.filter((x) => x.id !== target.id));
                if (liveItem.labels.includes(target.id)) {
                    liveItem.labels = liveItem.labels.filter((x) => x !== target.id);
                    await persistItem();
                }
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-hs-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.hsNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#hs-new-lbl-wheel")?.addEventListener("change", (e) => { newLabelColor = e.target.value || newLabelColor; rerender(); });
        bodyEl.querySelector("#hs-create-lbl-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#hs-new-lbl-name")?.value || "").trim();
            if (!name) return;
            const newLbl = { id: `hm_lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            await saveHomeLabelsCatalog([...allLabels, newLbl]);
            liveItem.labels.push(newLbl.id);
            await persistItem();
            rerender();
        });

        bodyEl.querySelectorAll("[data-hs-assign]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveItem.assignedTo = btn.dataset.hsAssign || "all";
                openPanel = "";
                await persistItem();
                rerender();
            });
        });

        bodyEl.querySelectorAll("[data-hs-tpl]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const tpl = HOME_CHECKLIST_TEMPLATES.find((t) => t.id === btn.dataset.hsTpl);
                if (!tpl) return;
                const ts = Date.now().toString(36);
                tpl.items.forEach((txt, idx) => liveItem.checklist.push({ id: `hcl_${ts}_${idx}`, title: txt, done: false }));
                openPanel = "";
                await persistItem();
                showToast(`Added ${tpl.label} steps!`, "success");
                rerender();
            });
        });

        bodyEl.querySelector("#hs-photo-file")?.addEventListener("change", async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                liveItem.imageUrl = await compressPhotoFile(file);
                await persistItem();
                showToast("Photo / receipt attached! 📷", "success");
                rerender();
            } catch (err) {
                showToast(err.message || "Could not load photo.", "error");
            }
        });
        bodyEl.querySelector("#hs-clear-photo")?.addEventListener("click", async () => { liveItem.imageUrl = ""; await persistItem(); rerender(); });
        bodyEl.querySelector("#hs-photo-url-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            liveItem.imageUrl = String(new FormData(e.target).get("imageUrl") || "").trim();
            await persistItem();
            rerender();
        });

        bodyEl.querySelector("#hs-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveItem.links.unshift({ id: `hlk_${Date.now().toString(36)}`, title, url });
            openPanel = "";
            await persistItem();
            rerender();
        });
        bodyEl.querySelectorAll(".hs-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveItem.links = liveItem.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistItem();
                rerender();
            });
        });

        bodyEl.querySelector("#hs-proj-slider")?.addEventListener("change", async (e) => {
            const val = Number(e.target.value) || 0;
            liveItem.progress = val;
            liveItem.completed = val >= 100;
            liveItem.status = val >= 100 ? "done" : (val > 0 ? "in_progress" : "planned");
            await persistItem();
            if (val >= 100) showToast("Home project completed! 🎉", "success");
            rerender();
        });

        bodyEl.querySelector("#hs-cl-add-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "").trim();
            if (!title) return;
            liveItem.checklist.push({ id: `hcl_${Date.now().toString(36)}`, title, done: false });
            await persistItem();
            rerender();
        });
        bodyEl.querySelectorAll(".hs-cl-cb").forEach((cb) => {
            cb.addEventListener("change", async (e) => {
                const it = liveItem.checklist.find((x) => x.id === cb.dataset.clId);
                if (!it) return;
                it.done = cb.checked;
                if (liveItem.recordType === "project" && liveItem.checklist.length > 0) {
                    const doneCnt = liveItem.checklist.filter((x) => x.done).length;
                    liveItem.progress = Math.round((doneCnt / liveItem.checklist.length) * 100);
                    liveItem.completed = liveItem.progress >= 100;
                    liveItem.status = liveItem.completed ? "done" : (liveItem.progress > 0 ? "in_progress" : "planned");
                }
                if (it.done) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
                await persistItem();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".hs-cl-rm").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveItem.checklist = liveItem.checklist.filter((x) => x.id !== btn.dataset.clId);
                await persistItem();
                rerender();
            });
        });

        bodyEl.querySelector("#hs-comment-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const txt = String(bodyEl.querySelector("#hs-comment-inp")?.value || "").trim();
            if (!txt) return;
            const actor = getCurrentActor();
            liveItem.comments.unshift({
                id: `hcm_${Date.now().toString(36)}`,
                text: txt,
                authorName: actor.name,
                authorAvatar: actor.avatar,
                authorPhotoUrl: actor.photoUrl,
                authorUid: actor.uid,
                createdAt: new Date().toISOString()
            });
            await persistItem();
            showToast("Service log updated!", "success");
            rerender();
        });
        bodyEl.querySelectorAll(".hs-cm-del").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveItem.comments = liveItem.comments.filter((c) => c.id !== btn.dataset.cmId);
                await persistItem();
                rerender();
            });
        });
    };

    openModal(`${getRecordMeta(liveItem.recordType).icon} Home Studio`, `<div id="hs-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderBody(bodyEl)
    });
}

// ============================================================================
// CREATE NEW HOME ITEM MODAL (ALL 8 TYPES INCLUDING VEHICLE + BOARD TARGET)
// ============================================================================

function openCreateHomeItemModal(defaultType = "chore", { defaultCol = "", defaultBoardId = "" } = {}) {
    let pickedType = RECORD_TYPE_META[defaultType] ? defaultType : "chore";
    let pickedCover = getRecordMeta(pickedType).defaultCover;
    let userPickedCover = false;
    let uploadedPhoto = "";

    const tomorrowISO = (() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        return getTodayISO(d);
    })();
    const initDue = defaultCol === "upcoming" ? tomorrowISO : getTodayISO();

    const renderForm = (bodyEl) => {
        const meta = getRecordMeta(pickedType);
        const targetScope = pickedType === "chore"
            ? "chores"
            : (["maintenance", "project", "vehicle"].includes(pickedType) ? "maintenance" : "");
        const scopeBoards = targetScope ? getBoardsForScope(targetScope) : [];
        const initBoardId = defaultBoardId && scopeBoards.some((b) => b.id === defaultBoardId)
            ? defaultBoardId
            : (targetScope === "chores" ? homeStore.activeChoreBoardId : targetScope === "maintenance" ? homeStore.activeMaintBoardId : "default");

        bodyEl.innerHTML = `
            <form id="home-create-form" class="space-y-3.5">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[10.5px] font-semibold muted-text mb-1">Record Type</label>
                        <select name="recordType" id="hc-type-sel" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                            ${Object.values(RECORD_TYPE_META).map((rt) => `
                                <option value="${rt.id}" ${pickedType === rt.id ? "selected" : ""}>${rt.icon} ${escapeHtml(rt.label)}</option>
                            `).join("")}
                        </select>
                    </div>
                    ${scopeBoards.length > 1 ? `
                        <div>
                            <label class="block text-[10.5px] font-semibold muted-text mb-1">Board</label>
                            <select name="boardId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                                ${scopeBoards.map((b) => `<option value="${escapeHtml(b.id)}" ${initBoardId === b.id ? "selected" : ""}>${escapeHtml(b.icon)} ${escapeHtml(b.name)}</option>`).join("")}
                            </select>
                        </div>
                    ` : `
                        <div>
                            <label class="block text-[10.5px] font-semibold muted-text mb-1">Room / Area</label>
                            <select name="room" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                                ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${(pickedType === "vehicle" && r === "Garage") ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                            </select>
                        </div>
                    `}
                </div>

                ${scopeBoards.length > 1 && pickedType !== "vehicle" ? `
                    <div>
                        <label class="block text-[10.5px] font-semibold muted-text mb-1">Room / Area</label>
                        <select name="room" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                            ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join("")}
                        </select>
                    </div>
                ` : ""}

                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="${
                    pickedType === "chore" ? "e.g., Vacuum living room, Take out trash"
                    : pickedType === "maintenance" ? "e.g., Replace HVAC air filter, Clean gutters"
                    : pickedType === "project" ? "e.g., Repaint nursery, Build backyard pergola"
                    : pickedType === "vehicle" ? "e.g., Oil Change, Tire Rotation, Brake Check, Registration"
                    : pickedType === "appliance" ? "e.g., Kitchen Refrigerator, Bosch Dishwasher"
                    : pickedType === "inventory" ? "e.g., 65-inch OLED TV, Cordless Drill Set"
                    : pickedType === "utility" ? "e.g., Electricity, Fiber Internet, Water"
                    : "e.g., Home Insurance Policy, Lease Agreement"
                }">

                ${pickedType === "chore" ? `
                    <div class="grid grid-cols-3 gap-2">
                        <select name="assignedTo" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                            ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                        </select>
                        <select name="frequency" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                            ${FREQUENCIES.map((f) => `<option value="${f.id}" ${f.id === "weekly" ? "selected" : ""}>${f.label}</option>`).join("")}
                        </select>
                        <input type="date" name="dueDate" value="${escapeHtml(initDue)}" class="app-input px-2.5 py-2 rounded-2xl text-xs">
                    </div>
                ` : ""}

                ${pickedType === "vehicle" ? `
                    <div class="grid grid-cols-2 gap-2.5">
                        <input name="vehicleName" required class="app-input px-3 py-2 rounded-2xl text-xs font-semibold" placeholder="Vehicle (e.g., 2024 Honda CR-V)">
                        <input name="mileage" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Mileage (e.g., 32,500)">
                    </div>
                    <div class="grid grid-cols-3 gap-2">
                        <div><label class="block text-[10px] muted-text mb-0.5">Start Date</label><input type="date" name="startDate" value="${getTodayISO()}" class="app-input w-full px-2 py-2 rounded-2xl text-xs"></div>
                        <div><label class="block text-[10px] muted-text mb-0.5">Due / Next Service</label><input type="date" name="dueDate" class="app-input w-full px-2 py-2 rounded-2xl text-xs"></div>
                        <div>
                            <label class="block text-[10px] muted-text mb-0.5">Repeat</label>
                            <select name="frequency" class="app-input w-full px-2 py-2 rounded-2xl text-xs font-semibold">
                                ${FREQUENCIES.map((f) => `<option value="${f.id}">${f.label}</option>`).join("")}
                            </select>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        <input name="vendor" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Mechanic / Dealership">
                        <input type="number" step="0.01" min="0" name="cost" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Service Cost ($)">
                    </div>
                ` : ""}

                ${pickedType === "maintenance" ? `
                    <div class="grid grid-cols-2 gap-2.5">
                        <input type="date" name="dueDate" value="${getTodayISO()}" class="app-input px-3 py-2 rounded-2xl text-xs">
                        <select name="frequency" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                            ${FREQUENCIES.map((f) => `<option value="${f.id}">${f.label}</option>`).join("")}
                        </select>
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        <input name="vendor" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Contractor / Vendor / DIY">
                        <input type="number" step="0.01" min="0" name="cost" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Est. Cost ($)">
                    </div>
                ` : ""}

                ${pickedType === "project" ? `
                    <div class="grid grid-cols-3 gap-2">
                        <select name="assignedTo" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                            ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                        </select>
                        <input type="number" step="1" min="0" name="budget" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Budget ($)">
                        <input type="date" name="dueDate" class="app-input px-2.5 py-2 rounded-2xl text-xs" title="Target Date">
                    </div>
                ` : ""}

                ${pickedType === "appliance" ? `
                    <div class="grid grid-cols-3 gap-2">
                        <input name="brand" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Brand">
                        <input name="model" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Model #">
                        <input name="serial" class="app-input px-2.5 py-2 rounded-2xl text-xs font-mono" placeholder="Serial #">
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        <div><label class="block text-[10px] muted-text mb-0.5">Purchase Date</label><input type="date" name="purchaseDate" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs"></div>
                        <div><label class="block text-[10px] muted-text mb-0.5">Warranty Expiry</label><input type="date" name="warrantyExpiry" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs"></div>
                    </div>
                ` : ""}

                ${pickedType === "inventory" ? `
                    <div class="grid grid-cols-2 gap-2.5">
                        <input type="number" min="1" name="quantity" value="1" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Quantity">
                        <input type="number" step="1" min="0" name="value" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Est. Value ($ each)">
                    </div>
                ` : ""}

                ${pickedType === "utility" ? `
                    <div class="grid grid-cols-2 gap-2.5">
                        <input name="vendor" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Provider Name">
                        <input name="accountNo" class="app-input px-3 py-2 rounded-2xl text-xs font-mono" placeholder="Account # (opt.)">
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        <input type="number" step="0.01" min="0" name="cost" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Avg Monthly ($)">
                        <input type="date" name="dueDate" class="app-input px-3 py-2 rounded-2xl text-xs" title="Next Due Date">
                    </div>
                ` : ""}

                ${pickedType === "document" ? `
                    <input type="url" name="url" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Cloud PDF / Drive Link (optional)">
                ` : ""}

                <!-- Cover Gradient Preset -->
                <div class="subtle-card p-3 rounded-2xl space-y-1.5">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🎨 Card Cover (Full Cover Studio inside card)</p>
                    <div class="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                        ${CARD_COVER_PRESETS.map((cp) => `
                            <button type="button" data-hc-cover="${cp.id}" title="${escapeHtml(cp.label)}" class="h-6 rounded-xl border-2 cursor-pointer ${pickedCover === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}" style="background:${cp.css};"></button>
                        `).join("")}
                    </div>
                </div>

                <div class="flex items-center gap-2">
                    <textarea name="notes" rows="2" class="app-input flex-1 px-3 py-2 rounded-2xl text-xs" placeholder="Notes, oil grade, measurements, or details..."></textarea>
                    <label class="btn-secondary px-3 py-3 rounded-2xl text-xs font-bold cursor-pointer flex-shrink-0 text-center" title="Attach photo or receipt">
                        📷<span class="block text-[9px] mt-0.5">${uploadedPhoto ? "Added" : "Photo"}</span>
                        <input type="file" id="hc-photo-inp" accept="image/*" class="hidden">
                    </label>
                </div>

                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="hc-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save ${escapeHtml(meta.short)}</button>
                </div>
            </form>
        `;

        bodyEl.querySelector("#hc-type-sel")?.addEventListener("change", (e) => {
            pickedType = e.target.value;
            if (!userPickedCover) pickedCover = getRecordMeta(pickedType).defaultCover;
            renderForm(bodyEl);
        });

        bodyEl.querySelectorAll("[data-hc-cover]").forEach((btn) => {
            btn.addEventListener("click", () => {
                userPickedCover = true;
                pickedCover = btn.dataset.hcCover;
                bodyEl.querySelectorAll("[data-hc-cover]").forEach((b) => {
                    const on = b.dataset.hcCover === pickedCover;
                    b.classList.toggle("border-white", on);
                    b.classList.toggle("ring-2", on);
                    b.classList.toggle("ring-teal-400", on);
                    b.classList.toggle("scale-105", on);
                });
            });
        });

        bodyEl.querySelector("#hc-photo-inp")?.addEventListener("change", async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                uploadedPhoto = await compressPhotoFile(file);
                showToast("Photo attached! 📷", "success");
                renderForm(bodyEl);
            } catch (err) {
                showToast(err.message || "Could not load photo.", "error");
            }
        });

        bodyEl.querySelector("#hc-cancel")?.addEventListener("click", closeModal);
        bodyEl.querySelector("#home-create-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!state.householdId) return;
            const fd = new FormData(e.target);
            const urlVal = String(fd.get("url") || "").trim();
            const chosenBoardId = String(fd.get("boardId") || initBoardId || "default");
            const isDefaultBoard = chosenBoardId === "default";
            const initStatus = isDefaultBoard && defaultCol && MAINT_BOARD_COLS.some((c) => c.id === defaultCol) ? defaultCol : "planned";
            const initListId = !isDefaultBoard ? (defaultCol || "") : "";

            await addDoc(householdCol(state.householdId, "home"), {
                recordType: pickedType,
                title: String(fd.get("title") || "").trim(),
                room: String(fd.get("room") || (pickedType === "vehicle" ? "Garage" : "Whole House")),
                boardId: chosenBoardId,
                listId: initListId,
                assignedTo: String(fd.get("assignedTo") || "all"),
                frequency: String(fd.get("frequency") || (pickedType === "chore" ? "weekly" : "once")),
                startDate: String(fd.get("startDate") || ""),
                dueDate: String(fd.get("dueDate") || ""),
                status: initStatus,
                progress: initStatus === "done" ? 100 : (initStatus === "in_progress" ? 40 : (initStatus === "waiting" ? 75 : 0)),
                completed: initStatus === "done",
                completionCount: 0,
                vehicleName: String(fd.get("vehicleName") || "").trim(),
                mileage: String(fd.get("mileage") || "").trim(),
                vendor: String(fd.get("vendor") || "").trim(),
                cost: Math.max(0, parseFloat(fd.get("cost")) || 0),
                budget: Math.max(0, parseFloat(fd.get("budget")) || 0),
                brand: String(fd.get("brand") || "").trim(),
                model: String(fd.get("model") || "").trim(),
                serial: String(fd.get("serial") || "").trim(),
                purchaseDate: String(fd.get("purchaseDate") || ""),
                warrantyExpiry: String(fd.get("warrantyExpiry") || ""),
                quantity: Math.max(1, parseInt(fd.get("quantity"), 10) || 1),
                value: Math.max(0, parseFloat(fd.get("value")) || 0),
                accountNo: String(fd.get("accountNo") || "").trim(),
                notes: String(fd.get("notes") || "").trim(),
                url: urlVal,
                links: urlVal ? [{ id: `hlk_${Date.now().toString(36)}`, title: "Document Link", url: urlVal }] : [],
                imageUrl: uploadedPhoto,
                coverColor: pickedCover,
                coverPattern: "none",
                coverMode: "banner",
                labels: [],
                checklist: [],
                comments: [],
                createdBy: state.userId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            closeModal();
            showToast(`${getRecordMeta(pickedType).label} added! ✨`, "success");
        });
    };

    openModal("🏡 New Home & Household Card", `<div id="hc-modal-root"></div>`, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => renderForm(bodyEl)
    });
}

// ============================================================================
// EVENT BINDINGS, BOARD SWITCHING & KANBAN DRAG-AND-DROP
// ============================================================================

function bindHomeEvents(container, navigate, allHome, canDelete) {
    const rerender = () => renderHomeManager(container, navigate);

    container.querySelector("#home-add-chore-btn")?.addEventListener("click", () => {
        openCreateHomeItemModal("chore", { defaultBoardId: homeStore.activeChoreBoardId });
    });
    container.querySelector("#home-add-maint-btn")?.addEventListener("click", () => {
        openCreateHomeItemModal("maintenance", { defaultBoardId: homeStore.activeMaintBoardId });
    });
    container.querySelector("#home-add-vehicle-btn")?.addEventListener("click", () => {
        openCreateHomeItemModal("vehicle", { defaultBoardId: homeStore.activeMaintBoardId });
    });

    container.querySelectorAll("[data-quick-add-home]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openCreateHomeItemModal(btn.dataset.quickAddHome || "chore", {
                defaultCol: btn.dataset.quickCol || "",
                defaultBoardId: btn.dataset.quickBoard || ""
            });
        });
    });

    container.querySelector("#home-toggle-all-tabs-btn")?.addEventListener("click", () => {
        homeStore.showAllTabs = !homeStore.showAllTabs;
        rerender();
    });

    container.querySelectorAll("[data-home-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            homeStore.activeTab = btn.dataset.homeTab;
            rerender();
        });
    });

    // Custom Board Switcher Events
    container.querySelectorAll("[data-hm-switch-board]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const scope = btn.dataset.hmBoardScope;
            const bid = btn.dataset.hmSwitchBoard || "default";
            if (scope === "chores") homeStore.activeChoreBoardId = bid;
            else homeStore.activeMaintBoardId = bid;
            rerender();
        });
    });

    container.querySelectorAll("[data-hm-new-board]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openBoardEditorModal(btn.dataset.hmNewBoard || "chores", null, { onSaved: rerender });
        });
    });

    container.querySelectorAll("[data-hm-edit-board]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const scope = btn.dataset.hmEditBoard || "chores";
            const activeId = scope === "chores" ? homeStore.activeChoreBoardId : homeStore.activeMaintBoardId;
            const board = getBoardsForScope(scope).find((b) => b.id === activeId);
            if (board && !board.isDefault) {
                openBoardEditorModal(scope, board, { onSaved: rerender });
            }
        });
    });

    container.querySelectorAll("[data-hm-add-list]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const scope = btn.dataset.hmAddList || "chores";
            const activeId = scope === "chores" ? homeStore.activeChoreBoardId : homeStore.activeMaintBoardId;
            const board = getBoardsForScope(scope).find((b) => b.id === activeId);
            if (board && !board.isDefault) {
                openAddCustomListModal(scope, board, rerender);
            }
        });
    });

    // Studio Controls
    container.querySelector("#home-search-inp")?.addEventListener("input", (e) => {
        const pos = e.target.selectionStart || e.target.value.length;
        homeStore.searchTerm = e.target.value;
        rerender();
        const nextInp = container.querySelector("#home-search-inp");
        if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
    });
    container.querySelector("#home-room-filter")?.addEventListener("change", (e) => {
        homeStore.roomFilter = e.target.value || "all";
        rerender();
    });
    container.querySelector("#home-label-filter")?.addEventListener("change", (e) => {
        homeStore.labelFilter = e.target.value || "all";
        rerender();
    });
    container.querySelectorAll("[data-maint-type-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            homeStore.maintTypeFilter = btn.dataset.maintTypeFilter || "all";
            rerender();
        });
    });
    container.querySelectorAll("[data-home-person-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.homePersonPick;
            homeStore.assigneeFilter = homeStore.assigneeFilter === id ? "all" : id;
            rerender();
        });
    });
    container.querySelector("#home-clear-filters")?.addEventListener("click", () => {
        homeStore.assigneeFilter = "all";
        homeStore.roomFilter = "all";
        homeStore.labelFilter = "all";
        homeStore.maintTypeFilter = "all";
        homeStore.searchTerm = "";
        rerender();
    });

    container.querySelectorAll("[data-home-viewmode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const mode = btn.dataset.homeViewmode === "grid" ? "grid" : "board";
            if (homeStore.activeTab === "chores") homeStore.choreViewMode = mode;
            else homeStore.maintViewMode = mode;
            rerender();
        });
    });

    container.querySelectorAll("[data-home-density]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            homeStore.cardDensity = btn.dataset.homeDensity === "compact" ? "compact" : "rich";
            await saveUserPrefs({ homeCardDensity: homeStore.cardDensity });
            rerender();
        });
    });

    container.querySelector("#home-backdrop-btn")?.addEventListener("click", () => {
        const activeBoard = getActiveBoardForTab();
        const scope = homeStore.activeTab === "chores" ? "chores" : homeStore.activeTab === "maintenance" ? "maintenance" : "";
        const curBd = (activeBoard && !activeBoard.isDefault && activeBoard.backdrop) ? activeBoard.backdrop : homeStore.backdrop;
        openHomeBackdropModal(curBd, {
            boardScope: scope,
            boardId: activeBoard?.id || "default",
            onSaved: rerender
        });
    });

    // 1-Tap Completion Circle on Card Front
    container.querySelectorAll(".home-quick-complete-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const item = allHome.find((h) => h.id === btn.dataset.homeId);
            if (item) await toggleHomeItemCompletion(item, btn);
        });
    });

    // Click Any Luminous Home Card -> Open 2-Column Home Studio
    container.querySelectorAll("[data-home-card]").forEach((card) => {
        card.addEventListener("click", (e) => {
            if (e.target.closest("button, a, input")) return;
            const item = allHome.find((h) => h.id === card.dataset.homeCard);
            if (item) openHomeStudioModal(item, { onSaved: rerender });
        });
    });

    // Drag-and-Drop Across Default & Custom Kanban Columns
    let draggedHomeId = null;
    container.querySelectorAll("[data-home-drag-id]").forEach((card) => {
        card.addEventListener("dragstart", (e) => {
            draggedHomeId = card.dataset.homeDragId;
            card.classList.add("dragging");
            e.dataTransfer.setData("text/plain", draggedHomeId);
            e.dataTransfer.effectAllowed = "move";
        });
        card.addEventListener("dragend", () => {
            card.classList.remove("dragging");
            container.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
        });
    });

    container.querySelectorAll("[data-home-drop-col]").forEach((colEl) => {
        colEl.addEventListener("dragover", (e) => {
            e.preventDefault();
            colEl.classList.add("drag-over");
        });
        colEl.addEventListener("dragleave", () => colEl.classList.remove("drag-over"));
        colEl.addEventListener("drop", async (e) => {
            e.preventDefault();
            colEl.classList.remove("drag-over");
            const id = e.dataTransfer.getData("text/plain") || draggedHomeId;
            const targetCol = colEl.dataset.homeDropCol;
            const kind = colEl.dataset.homeDropKind;
            const isCustomBoard = colEl.dataset.homeDropCustom === "1";
            const colLabel = colEl.dataset.homeDropLabel || targetCol;
            const item = allHome.find((h) => h.id === id);
            if (!item || !targetCol || !state.householdId) return;

            if (isCustomBoard) {
                const marksDone = isDoneListLabel(colLabel);
                await ensureHomeItemInPrimaryCollection(item, {
                    listId: targetCol,
                    completed: marksDone,
                    status: marksDone ? "done" : (item.status === "done" ? "in_progress" : item.status),
                    progress: marksDone ? 100 : (Number(item.progress) >= 100 ? 50 : (Number(item.progress) || 0))
                });
                showToast(`Moved "${item.title}" to ${colLabel}.`, "success");
                return;
            }

            if (kind === "chore") {
                const todayISO = getTodayISO();
                if (targetCol === "done") {
                    if (!item.completed) await toggleHomeItemCompletion(item, colEl);
                } else if (targetCol === "today") {
                    await ensureHomeItemInPrimaryCollection(item, { dueDate: todayISO, completed: false });
                    showToast(`Scheduled "${item.title}" for Today!`, "success");
                } else if (targetCol === "upcoming") {
                    const nextDt = item.dueDate && item.dueDate > todayISO ? item.dueDate : advanceByFrequency(todayISO, "daily");
                    await ensureHomeItemInPrimaryCollection(item, { dueDate: nextDt, completed: false });
                    showToast(`Moved "${item.title}" to ${formatDateShort(nextDt)}.`, "info");
                } else if (targetCol === "overdue") {
                    await ensureHomeItemInPrimaryCollection(item, { completed: false });
                }
                return;
            }

            if (kind === "maint") {
                if (targetCol === "done") {
                    if (!item.completed) await toggleHomeItemCompletion(item, colEl);
                } else {
                    const nextProg = targetCol === "planned"
                        ? (Number(item.progress) >= 100 ? 0 : (Number(item.progress) || 0))
                        : targetCol === "in_progress"
                            ? (Number(item.progress) > 0 && Number(item.progress) < 100 ? Number(item.progress) : 40)
                            : (Number(item.progress) >= 60 && Number(item.progress) < 100 ? Number(item.progress) : 75);
                    await ensureHomeItemInPrimaryCollection(item, {
                        status: targetCol,
                        progress: nextProg,
                        completed: false
                    });
                    showToast(`Moved "${item.title}" to ${MAINT_BOARD_COLS.find((c) => c.id === targetCol)?.label || targetCol}.`, "success");
                }
            }
        });
    });

    // Quick Supplies -> Shared Shopping List
    container.querySelector("#home-quick-supply-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = String(new FormData(e.target).get("supplyName") || "").trim();
        if (!name) return;
        const added = await syncLowStockToGrocery({
            name,
            category: "Household",
            productIcon: guessProductIcon(name, "Household")
        });
        e.target.reset();
        showToast(added ? `Added "${name}" to Shared Shopping List!` : `"${name}" is already on your shopping list.`, "success");
    });
}
