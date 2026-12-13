// ============================================================================
// NestKnot — Structured Appointments & Post-Appointment Wrap-Up Engine
// Categorized Types • Saved Contact Quick-Fill • Maps/Call/Email Actions
// Full Card Display: Provider, Prep Notes, Measurements, Vitals, Meds,
// Summary, Follow-Up, Copay & Portal Link • One-Screen Wrap-Up Sync
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    updateDoc,
    serverTimestamp
} from "./firebase.js";

import {
    state,
    getTodayISO,
    formatDateShort,
    formatTime12h,
    escapeHtml,
    getProfileById,
    canViewModule
} from "./state.js";

import {
    openModal,
    closeModal,
    showToast,
    createSparkleAnimation
} from "./ui-core.js";

// ============================================================================
// 1. CATEGORIZED APPOINTMENT TYPES (ALL LIFE STAGES + CUSTOM)
// ============================================================================

export const APPOINTMENT_TYPE_GROUPS = [
    {
        group: "General Medical & Dental",
        types: [
            "Primary Care / Checkup",
            "Dental",
            "Vision / Optometrist",
            "Specialist",
            "Lab Work / Blood Test",
            "Vaccination / Shot",
            "Physical Therapy / Rehab",
            "Mental Health / Therapy"
        ]
    },
    {
        group: "Pregnancy & Baby",
        types: [
            "OB/GYN",
            "Ultrasound",
            "Midwife / Doula",
            "Lactation Consultant",
            "Pediatrician",
            "Well-Baby Checkup",
            "Postpartum Follow-Up"
        ]
    },
    {
        group: "Family & School",
        types: [
            "Parent-Teacher Conference",
            "School Counseling / IEP",
            "Tutoring / Class",
            "Extracurricular / Recital"
        ]
    },
    {
        group: "Pets",
        types: [
            "Vet Checkup",
            "Pet Vaccination",
            "Pet Grooming"
        ]
    },
    {
        group: "Home, Auto & Personal Care",
        types: [
            "Home Repair / Technician",
            "Auto Service / Inspection",
            "Hair / Salon / Personal Care"
        ]
    },
    {
        group: "Work, Legal & Finance",
        types: [
            "Client / Work Meeting",
            "Tax / Financial Advisor",
            "Legal / Notary",
            "Government / DMV / Permit"
        ]
    }
];

export const ALL_STANDARD_APPOINTMENT_TYPES = APPOINTMENT_TYPE_GROUPS.flatMap((g) => g.types);

// ============================================================================
// 2. HELPERS & SAVED CONTACT QUICK-FILL
// ============================================================================

export function isAppointmentTask(task) {
    if (!task) return false;
    return task.category === "Appointment" || Boolean(task.appointment);
}

export function getAppointmentTypeLabel(appt) {
    if (!appt) return "Appointment";
    return (appt.customType || appt.type || "Appointment").trim();
}

export function getAppointmentProviderName(appt) {
    if (!appt) return "";
    return [appt.fname, appt.lname].filter(Boolean).join(" ").trim();
}

export function getAppointmentPhone(appt) {
    if (!appt) return "";
    return (appt.phone || appt.contact || "").trim();
}

export function hasAppointmentWrapUp(task) {
    const w = task?.wrapUp || task?.appointment?.wrapUp || null;
    if (!w) return false;
    return Boolean(
        w.summary
        || w.portalLink
        || (w.copay !== "" && w.copay !== null && w.copay !== undefined && Number(w.copay) > 0)
        || (Array.isArray(w.medications) && w.medications.length > 0)
        || (w.measurements && Object.values(w.measurements).some((v) => String(v || "").trim()))
        || w.followUpDate
    );
}

function sanitizeTelHref(phone) {
    return String(phone || "").replace(/[^0-9+*#]/g, "");
}

function sanitizeHttpUrl(url) {
    const trimmed = String(url || "").trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

function addOffsetToDateISO(baseISO, { days = 0, months = 0 } = {}) {
    const base = baseISO && /^\d{4}-\d{2}-\d{2}$/.test(baseISO)
        ? new Date(`${baseISO}T12:00:00`)
        : new Date();
    if (months) base.setMonth(base.getMonth() + months);
    if (days) base.setDate(base.getDate() + days);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, "0");
    const d = String(base.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function getSavedAppointmentContacts() {
    const map = new Map();
    const tasks = Array.isArray(state.tasks) ? state.tasks : [];

    tasks.forEach((t) => {
        const appt = t?.appointment;
        if (!appt) return;

        const provider = getAppointmentProviderName(appt);
        const clinic = (appt.clinic || "").trim();
        const typeLabel = getAppointmentTypeLabel(appt);
        if (!provider && !clinic && !appt.address && !getAppointmentPhone(appt) && !appt.email) return;

        const key = `${provider.toLowerCase()}|${clinic.toLowerCase()}|${typeLabel.toLowerCase()}`;
        const existing = map.get(key);
        const score = (t.date || "0000-00-00");
        if (!existing || score >= existing._score) {
            map.set(key, {
                _score: score,
                label: [provider || clinic || "Saved Contact", clinic && provider ? `(${clinic})` : "", typeLabel !== "Appointment" ? `• ${typeLabel}` : ""]
                    .filter(Boolean)
                    .join(" "),
                fname: (appt.fname || "").trim(),
                lname: (appt.lname || "").trim(),
                clinic,
                address: (appt.address || "").trim(),
                phone: getAppointmentPhone(appt),
                email: (appt.email || "").trim(),
                type: (appt.type || "").trim(),
                customType: (appt.customType || "").trim()
            });
        }
    });

    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

// ============================================================================
// 3. CONDITIONAL APPOINTMENT FORM FIELDS (QUICK ADD + MY DAY + EDIT)
// ============================================================================

export function renderAppointmentFormFields(existingAppt = null, { prefix = "appt" } = {}) {
    const appt = existingAppt || {};
    const savedContacts = getSavedAppointmentContacts();

    const rawType = (appt.type || "").trim();
    const rawCustom = (appt.customType || "").trim();
    const isStandard = rawType && ALL_STANDARD_APPOINTMENT_TYPES.includes(rawType);
    const isCustom = Boolean((!isStandard && (rawCustom || rawType)));
    const selectedDropdownVal = isStandard ? rawType : (isCustom ? "Custom" : "");
    const customInputVal = isCustom ? (rawCustom || rawType) : "";

    return `
        <div class="appt-section-card space-y-3" data-appt-fields-root="${escapeHtml(prefix)}">
            <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                    <span>🩺</span>
                    <span>Appointment Details</span>
                </span>
                ${savedContacts.length > 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${savedContacts.length} saved contact${savedContacts.length > 1 ? "s" : ""}</span>` : ""}
            </div>

            ${savedContacts.length > 0 ? `
                <div>
                    <label class="block text-[11px] font-semibold mb-1 muted-text">⚡ Quick-Fill from Previous Contact</label>
                    <select class="appt-quickfill-select app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="">— Pick a saved doctor, clinic, or contact to autofill —</option>
                        ${savedContacts.map((c, idx) => `
                            <option value="${idx}">${escapeHtml(c.label)}</option>
                        `).join("")}
                    </select>
                </div>
            ` : ""}

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div class="${isCustom ? "" : "sm:col-span-2"} appt-type-col">
                    <label class="block text-[11px] font-semibold mb-1 muted-text">Appointment Type</label>
                    <select name="${escapeHtml(prefix)}_type" class="appt-type-select app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm">
                        <option value="">Select appointment type...</option>
                        ${APPOINTMENT_TYPE_GROUPS.map((grp) => `
                            <optgroup label="${escapeHtml(grp.group)}">
                                ${grp.types.map((t) => `
                                    <option value="${escapeHtml(t)}" ${selectedDropdownVal === t ? "selected" : ""}>${escapeHtml(t)}</option>
                                `).join("")}
                            </optgroup>
                        `).join("")}
                        <option value="Custom" ${selectedDropdownVal === "Custom" ? "selected" : ""}>✨ Custom Type...</option>
                    </select>
                </div>

                <div class="appt-custom-type-wrap ${isCustom ? "" : "hidden"}">
                    <label class="block text-[11px] font-semibold mb-1 muted-text">Custom Appointment Type</label>
                    <input
                        type="text"
                        name="${escapeHtml(prefix)}_customType"
                        value="${escapeHtml(customInputVal)}"
                        class="appt-custom-type-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                        placeholder="e.g., Chiropractor, Speech Therapy"
                    >
                </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[11px] font-semibold mb-1 muted-text">First Name</label>
                    <input
                        type="text"
                        name="${escapeHtml(prefix)}_fname"
                        value="${escapeHtml(appt.fname || "")}"
                        class="appt-fname-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                        placeholder="e.g., Dr. Sarah"
                    >
                </div>
                <div>
                    <label class="block text-[11px] font-semibold mb-1 muted-text">Last Name</label>
                    <input
                        type="text"
                        name="${escapeHtml(prefix)}_lname"
                        value="${escapeHtml(appt.lname || "")}"
                        class="appt-lname-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                        placeholder="e.g., Lee"
                    >
                </div>
            </div>

            <div>
                <label class="block text-[11px] font-semibold mb-1 muted-text">Clinic / Office / Business (Optional)</label>
                <input
                    type="text"
                    name="${escapeHtml(prefix)}_clinic"
                    value="${escapeHtml(appt.clinic || "")}"
                    class="appt-clinic-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                    placeholder="e.g., Sunshine Pediatrics, Suite 204"
                >
            </div>

            <div>
                <label class="block text-[11px] font-semibold mb-1 muted-text">Address</label>
                <input
                    type="text"
                    name="${escapeHtml(prefix)}_address"
                    value="${escapeHtml(appt.address || "")}"
                    class="appt-address-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                    placeholder="Street address, city, room/suite"
                >
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[11px] font-semibold mb-1 muted-text">Phone</label>
                    <input
                        type="tel"
                        name="${escapeHtml(prefix)}_phone"
                        value="${escapeHtml(getAppointmentPhone(appt))}"
                        class="appt-phone-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                        placeholder="(555) 123-4567"
                    >
                </div>
                <div>
                    <label class="block text-[11px] font-semibold mb-1 muted-text">Email</label>
                    <input
                        type="email"
                        name="${escapeHtml(prefix)}_email"
                        value="${escapeHtml(appt.email || "")}"
                        class="appt-email-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                        placeholder="office@clinic.com"
                    >
                </div>
            </div>

            <div>
                <label class="block text-[11px] font-semibold mb-1 muted-text">Questions to Ask / Prep Notes (Optional)</label>
                <textarea
                    name="${escapeHtml(prefix)}_prepNotes"
                    rows="2"
                    class="appt-prep-input app-input w-full px-3 py-2 rounded-2xl text-xs"
                    placeholder="e.g., Bring insurance card, ask about vitamin D drops or next vaccine..."
                >${escapeHtml(appt.prepNotes || "")}</textarea>
            </div>
        </div>
    `;
}

export function bindAppointmentFormFields(rootEl, { prefix = "appt" } = {}) {
    if (!rootEl) return;
    const block = rootEl.querySelector(`[data-appt-fields-root="${prefix}"]`) || rootEl;
    if (!block) return;

    const typeSel = block.querySelector(".appt-type-select");
    const typeCol = block.querySelector(".appt-type-col");
    const customWrap = block.querySelector(".appt-custom-type-wrap");
    const customInput = block.querySelector(".appt-custom-type-input");

    const syncCustomVisibility = () => {
        const showCustom = typeSel?.value === "Custom";
        customWrap?.classList.toggle("hidden", !showCustom);
        typeCol?.classList.toggle("sm:col-span-2", !showCustom);
        if (showCustom) customInput?.focus();
    };

    typeSel?.addEventListener("change", syncCustomVisibility);

    const quickFillSel = block.querySelector(".appt-quickfill-select");
    if (quickFillSel) {
        const savedContacts = getSavedAppointmentContacts();
        quickFillSel.addEventListener("change", () => {
            const idx = quickFillSel.value;
            if (idx === "") return;
            const picked = savedContacts[Number(idx)];
            if (!picked) return;

            const setVal = (sel, val) => {
                const el = block.querySelector(sel);
                if (el) el.value = val || "";
            };

            setVal(".appt-fname-input", picked.fname);
            setVal(".appt-lname-input", picked.lname);
            setVal(".appt-clinic-input", picked.clinic);
            setVal(".appt-address-input", picked.address);
            setVal(".appt-phone-input", picked.phone);
            setVal(".appt-email-input", picked.email);

            if (typeSel) {
                if (picked.type && ALL_STANDARD_APPOINTMENT_TYPES.includes(picked.type)) {
                    typeSel.value = picked.type;
                    if (customInput) customInput.value = "";
                } else if (picked.customType || picked.type) {
                    typeSel.value = "Custom";
                    if (customInput) customInput.value = picked.customType || picked.type;
                }
                syncCustomVisibility();
            }

            showToast(`Filled details for ${picked.fname || picked.clinic || "saved contact"}`, "info");
        });
    }
}

export function extractAppointmentFormData(formOrFormData, { prefix = "appt" } = {}) {
    const fd = formOrFormData instanceof FormData ? formOrFormData : new FormData(formOrFormData);
    const get = (k) => String(fd.get(`${prefix}_${k}`) || "").trim();

    const selectedType = get("type");
    const customTypeRaw = get("customType");
    const phone = get("phone");

    return {
        fname: get("fname"),
        lname: get("lname"),
        clinic: get("clinic"),
        address: get("address"),
        phone,
        contact: phone,
        email: get("email"),
        type: selectedType === "Custom" ? "" : selectedType,
        customType: selectedType === "Custom" ? customTypeRaw : "",
        prepNotes: get("prepNotes")
    };
}

// ============================================================================
// 4. FULL, CUTE & PROFESSIONAL APPOINTMENT + WRAP-UP CARD SNIPPET
// ============================================================================

export function renderAppointmentDetailsSnippet(task, { compact = false, showWrapUpBtn = true } = {}) {
    if (!isAppointmentTask(task)) return "";

    const appt = task.appointment || {};
    const typeLabel = getAppointmentTypeLabel(appt);
    const provider = getAppointmentProviderName(appt);
    const clinic = (appt.clinic || "").trim();
    const address = (appt.address || task.location || "").trim();
    const phone = getAppointmentPhone(appt);
    const email = (appt.email || "").trim();
    const prepNotes = (appt.prepNotes || "").trim();
    const wrapUp = task.wrapUp || appt.wrapUp || null;
    const hasWrapUp = hasAppointmentWrapUp(task);

    const mapsHref = address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : "";
    const telHref = sanitizeTelHref(phone);

    // Collect all Post-Appointment Wrap-Up details (never hide any filled field!)
    const meas = wrapUp?.measurements || {};
    const measurementTiles = [
        meas.weight     ? { icon: "⚖️", label: "Weight",       val: meas.weight } : null,
        meas.height     ? { icon: "📏", label: "Height",       val: meas.height } : null,
        meas.headOrSize ? { icon: "👶", label: "Head / Size",  val: meas.headOrSize } : null,
        meas.vitals     ? { icon: "❤️", label: "Vitals",       val: meas.vitals } : null,
        meas.extraLab   ? { icon: "🧪", label: "Lab / Result", val: meas.extraLab } : null
    ].filter(Boolean);

    const wrapMeds = Array.isArray(wrapUp?.medications)
        ? wrapUp.medications.filter((m) => m && String(m.name || "").trim())
        : [];
    const wrapSummary = String(wrapUp?.summary || "").trim();
    const wrapFollowDate = String(wrapUp?.followUpDate || "").trim();
    const wrapFollowTime = String(wrapUp?.followUpTime || "").trim();
    const wrapPortalLink = wrapUp?.portalLink ? sanitizeHttpUrl(wrapUp.portalLink) : "";
    const wrapCopayNum = wrapUp?.copay !== "" && wrapUp?.copay !== null && wrapUp?.copay !== undefined
        ? parseFloat(wrapUp.copay)
        : 0;
    const hasCopay = !Number.isNaN(wrapCopayNum) && wrapCopayNum > 0;

    return `
        <div class="appt-detail-box space-y-2.5">
            <!-- Header: Type Badge + Clinic + Wrap-Up Action Button -->
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span class="appt-type-badge">🩺 ${escapeHtml(typeLabel)}</span>
                    ${clinic ? `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full subtle-card truncate max-w-[200px]">🏥 ${escapeHtml(clinic)}</span>` : ""}
                </div>

                ${showWrapUpBtn ? `
                    <button
                        type="button"
                        data-appt-wrapup-id="${escapeHtml(task.id)}"
                        class="${hasWrapUp ? "appt-logged-badge" : "appt-wrapup-btn"}"
                        title="${hasWrapUp ? "Update visit summary, vitals, meds & follow-up" : "Log post-appointment notes, meds, measurements & follow-up"}"
                    >
                        <span>${hasWrapUp ? "✨ Visit Logged • Edit" : "📋 Wrap-Up"}</span>
                    </button>
                ` : ""}
            </div>

            <!-- Provider & Location Details -->
            ${(provider || address) ? `
                <div class="space-y-1">
                    ${provider ? `
                        <p class="text-xs flex items-baseline gap-1.5">
                            <span class="font-bold muted-text">With:</span>
                            <span class="font-bold">${escapeHtml(provider)}</span>
                        </p>
                    ` : ""}
                    ${address ? `
                        <p class="text-xs flex items-start gap-1.5">
                            <span class="font-bold muted-text flex-shrink-0">At:</span>
                            <a href="${mapsHref}" target="_blank" rel="noopener noreferrer" class="font-semibold hover:underline break-words" title="Open in Google Maps">
                                📍 ${escapeHtml(address)}
                            </a>
                        </p>
                    ` : ""}
                </div>
            ` : ""}

            <!-- Clickable Contact & Maps Action Pills -->
            ${(phone || email || address) ? `
                <div class="flex flex-wrap items-center gap-1.5">
                    ${phone ? `
                        <a href="tel:${escapeHtml(telHref)}" class="appt-action-link" title="Call ${escapeHtml(phone)}">
                            <span>📞</span><span>${escapeHtml(phone)}</span>
                        </a>
                    ` : ""}
                    ${email ? `
                        <a href="mailto:${encodeURIComponent(email)}" class="appt-action-link" title="Email ${escapeHtml(email)}">
                            <span>✉️</span><span class="truncate max-w-[200px]">${escapeHtml(email)}</span>
                        </a>
                    ` : ""}
                    ${address ? `
                        <a href="${mapsHref}" target="_blank" rel="noopener noreferrer" class="appt-action-link" title="Directions in Google Maps">
                            <span>🗺️</span><span>Directions ↗</span>
                        </a>
                    ` : ""}
                </div>
            ` : ""}

            <!-- Prep Notes / Questions to Ask (Always Visible When Filled) -->
            ${prepNotes ? `
                <div class="rounded-xl px-3 py-2 border app-border" style="background: rgba(139, 92, 246, 0.11);">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-300 mb-0.5">💭 Prep Notes &amp; Questions to Ask</p>
                    <p class="text-xs secondary-text whitespace-pre-wrap break-words">${escapeHtml(prepNotes)}</p>
                </div>
            ` : ""}

            <!-- FULL POST-APPOINTMENT WRAP-UP PANEL -->
            ${hasWrapUp ? `
                <div class="rounded-2xl p-3 space-y-2.5 border border-emerald-400/40" style="background: linear-gradient(145deg, rgba(16, 185, 129, 0.14), rgba(56, 189, 248, 0.08));">
                    <div class="flex flex-wrap items-center justify-between gap-1.5">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-300 flex items-center gap-1">
                            <span>✨</span>
                            <span>Post-Appointment Wrap-Up</span>
                        </span>
                        ${wrapUp?.savedAt ? `
                            <span class="text-[10px] font-semibold muted-text">
                                Logged ${escapeHtml(new Date(wrapUp.savedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}
                            </span>
                        ` : ""}
                    </div>

                    <!-- Measurements & Vitals Grid (All 5 Fields) -->
                    ${measurementTiles.length > 0 ? `
                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            ${measurementTiles.map((tile) => `
                                <div class="rounded-xl px-2.5 py-1.5 bg-white/55 dark:bg-black/25 border app-border">
                                    <p class="text-[9.5px] font-bold uppercase tracking-wider muted-text">${tile.icon} ${escapeHtml(tile.label)}</p>
                                    <p class="text-xs font-extrabold mt-0.5 break-words">${escapeHtml(tile.val)}</p>
                                </div>
                            `).join("")}
                        </div>
                    ` : ""}

                    <!-- Medications & Supplements Prescribed -->
                    ${wrapMeds.length > 0 ? `
                        <div class="space-y-1">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">💊 Medications &amp; Supplements (${wrapMeds.length})</p>
                            <div class="space-y-1">
                                ${wrapMeds.map((m) => `
                                    <div class="rounded-xl px-2.5 py-1.5 bg-white/55 dark:bg-black/25 border app-border text-xs flex flex-wrap items-center justify-between gap-1">
                                        <span class="font-bold">💊 ${escapeHtml(m.name)}</span>
                                        <span class="text-[11px] muted-text">
                                            ${[m.dosage, m.duration].filter(Boolean).map((x) => escapeHtml(x)).join(" • ") || "As directed"}
                                        </span>
                                    </div>
                                `).join("")}
                            </div>
                        </div>
                    ` : ""}

                    <!-- Full Visit Summary & Doctor's Instructions -->
                    ${wrapSummary ? `
                        <div class="rounded-xl px-2.5 py-2 bg-white/55 dark:bg-black/25 border app-border">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text mb-0.5">📝 Visit Summary &amp; Instructions</p>
                            <p class="text-xs secondary-text whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(wrapSummary)}</p>
                        </div>
                    ` : ""}

                    <!-- Follow-Up, Copay & Portal Link Footer Pills -->
                    ${(wrapFollowDate || hasCopay || wrapPortalLink) ? `
                        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                            ${wrapFollowDate ? `
                                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-700 dark:text-sky-300">
                                    📅 Follow-Up: ${escapeHtml(formatDateShort(wrapFollowDate))}${wrapFollowTime ? ` at ${escapeHtml(formatTime12h(wrapFollowTime))}` : ""}
                                </span>
                            ` : ""}
                            ${hasCopay ? `
                                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-700 dark:text-amber-300">
                                    💳 Copay: $${wrapCopayNum.toFixed(2)}
                                </span>
                            ` : ""}
                            ${wrapPortalLink ? `
                                <a href="${escapeHtml(wrapPortalLink)}" target="_blank" rel="noopener noreferrer" class="appt-action-link">
                                    <span>🔗</span><span>Visit Portal ↗</span>
                                </a>
                            ` : ""}
                        </div>
                    ` : ""}
                </div>
            ` : (!compact && showWrapUpBtn ? `
                <div class="rounded-xl px-3 py-2 border border-dashed app-border flex items-center justify-between gap-2 text-[11px] muted-text">
                    <span>No post-visit wrap-up logged yet (vitals, meds, notes &amp; follow-up).</span>
                    <button type="button" data-appt-wrapup-id="${escapeHtml(task.id)}" class="font-extrabold accent-gradient-text hover:underline flex-shrink-0">
                        Add Wrap-Up →
                    </button>
                </div>
            ` : "")}
        </div>
    `;
}

// ============================================================================
// 5. ONE-SCREEN POST-APPOINTMENT WRAP-UP MODAL
// ============================================================================

export function openAppointmentWrapUpModal(task, { onSaved = null } = {}) {
    if (!task || !state.householdId) return;

    const appt = task.appointment || {};
    const existingWrap = task.wrapUp || {};
    const existingMeds = Array.isArray(existingWrap.medications) ? existingWrap.medications : [];
    const existingMeas = existingWrap.measurements || {};
    const provider = getAppointmentProviderName(appt);
    const typeLabel = getAppointmentTypeLabel(appt);
    const person = getProfileById(task.profileId);
    const baseDate = task.date || getTodayISO();
    const defaultFollowUpDate = existingWrap.followUpDate || addOffsetToDateISO(baseDate, { months: 1 });
    const defaultFollowUpTitle = `Follow-Up: ${task.title || task.text || typeLabel}`;
    const canLogMoney = canViewModule("finance");

    const buildMedRowHtml = (med = {}) => `
        <div class="wrap-med-row subtle-card p-2.5 space-y-2">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input type="text" class="med-name app-input px-3 py-1.5 rounded-xl text-xs" placeholder="Medication / Vitamin name" value="${escapeHtml(med.name || "")}">
                <input type="text" class="med-dosage app-input px-3 py-1.5 rounded-xl text-xs" placeholder="Dose & schedule (e.g., 5ml 2x/day)" value="${escapeHtml(med.dosage || "")}">
                <div class="flex gap-1.5">
                    <input type="text" class="med-duration app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Duration (e.g., 10 days)" value="${escapeHtml(med.duration || "")}">
                    <button type="button" class="remove-med-row-btn icon-btn w-8 h-8 rounded-full text-rose-500 text-xs flex items-center justify-center flex-shrink-0" title="Remove">✕</button>
                </div>
            </div>
        </div>
    `;

    openModal(`📋 Post-Appointment Wrap-Up`, `
        <form id="appt-wrapup-form" class="space-y-4">

            <!-- Visit Context Header -->
            <div class="subtle-card p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="appt-type-badge">🩺 ${escapeHtml(typeLabel)}</span>
                        ${person ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full subtle-card">For ${escapeHtml(person.name)}</span>` : ""}
                    </div>
                    <p class="font-display font-extrabold text-sm sm:text-base mt-1 truncate">${escapeHtml(task.title || task.text || "Appointment")}</p>
                    <p class="text-xs muted-text truncate">
                        ${provider ? `With ${escapeHtml(provider)}` : ""}
                        ${appt.clinic ? ` • ${escapeHtml(appt.clinic)}` : ""}
                        ${task.date ? ` • ${escapeHtml(formatDateShort(task.date))}` : ""}
                    </p>
                </div>
                <p class="text-[11px] muted-text">Fill only what applies — everything saves together.</p>
            </div>

            <!-- SECTION 1: ONE-CLICK FOLLOW-UP APPOINTMENT -->
            <div class="appt-section-card space-y-3">
                <label class="flex items-center justify-between gap-2 cursor-pointer select-none">
                    <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                        <span>📅</span>
                        <span>Book Next Follow-Up Appointment</span>
                    </span>
                    <input type="checkbox" id="wrap-followup-toggle" class="app-checkbox" ${existingWrap.followUpDate ? "checked" : ""}>
                </label>

                <div id="wrap-followup-fields" class="${existingWrap.followUpDate ? "" : "hidden"} space-y-2.5 pt-1">
                    <p class="text-[11px] muted-text">Automatically copies ${escapeHtml(provider || appt.clinic || "provider")}, address, phone, email, and appointment type.</p>

                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" class="wrapup-quick-date-btn" data-offset-days="7">+1 Wk</button>
                        <button type="button" class="wrapup-quick-date-btn" data-offset-days="14">+2 Wks</button>
                        <button type="button" class="wrapup-quick-date-btn" data-offset-months="1">+1 Mo</button>
                        <button type="button" class="wrapup-quick-date-btn" data-offset-months="3">+3 Mos</button>
                        <button type="button" class="wrapup-quick-date-btn" data-offset-months="6">+6 Mos</button>
                        <button type="button" class="wrapup-quick-date-btn" data-offset-months="12">+1 Yr</button>
                    </div>

                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Follow-Up Title</label>
                        <input type="text" id="wrap-followup-title" class="app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm" value="${escapeHtml(defaultFollowUpTitle)}">
                    </div>

                    <div class="grid grid-cols-2 gap-2.5">
                        <div>
                            <label class="block text-[11px] font-semibold mb-1 muted-text">Next Date</label>
                            <input type="date" id="wrap-followup-date" class="app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm" value="${escapeHtml(defaultFollowUpDate)}">
                        </div>
                        <div>
                            <label class="block text-[11px] font-semibold mb-1 muted-text">Next Time</label>
                            <input type="time" id="wrap-followup-time" class="app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm" value="${escapeHtml(existingWrap.followUpTime || task.time || "")}">
                        </div>
                    </div>
                </div>
            </div>

            <!-- SECTION 2: MEDICATIONS & PRESCRIPTIONS -->
            <div class="appt-section-card space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                        <span>💊</span>
                        <span>Medications &amp; Supplements</span>
                    </span>
                    <button type="button" id="wrap-add-med-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">+ Add Med</button>
                </div>

                <div id="wrap-meds-list" class="space-y-2">
                    ${existingMeds.length > 0 ? existingMeds.map((m) => buildMedRowHtml(m)).join("") : buildMedRowHtml()}
                </div>

                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-0.5">
                    <input type="checkbox" id="wrap-med-reminder-cb" class="app-checkbox" checked>
                    <span>🔔 Also add medication reminders to Calendar / Reminders</span>
                </label>
            </div>

            <!-- SECTION 3: MEASUREMENTS, BABY GROWTH & VITALS -->
            <div class="appt-section-card space-y-2.5">
                <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <span>📏</span>
                    <span>Measurements, Baby Size &amp; Vitals (Optional)</span>
                </span>

                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Weight</label>
                        <input type="text" id="wrap-meas-weight" value="${escapeHtml(existingMeas.weight || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., 14 lb 6 oz">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Height / Length</label>
                        <input type="text" id="wrap-meas-height" value="${escapeHtml(existingMeas.height || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., 24.5 in">
                    </div>
                    <div class="col-span-2 sm:col-span-1">
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Head / Baby Size</label>
                        <input type="text" id="wrap-meas-head" value="${escapeHtml(existingMeas.headOrSize || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., 16 in / 70th %">
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Vitals (BP / Heart Rate / Temp)</label>
                        <input type="text" id="wrap-meas-vitals" value="${escapeHtml(existingMeas.vitals || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., BP 118/76 • HR 148 bpm">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Lab / Milestone / Other Result</label>
                        <input type="text" id="wrap-meas-lab" value="${escapeHtml(existingMeas.extraLab || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., Iron normal, rolling over">
                    </div>
                </div>
            </div>

            <!-- SECTION 4: IMPORTANT NOTES, PORTAL LINK & COPAY -->
            <div class="appt-section-card space-y-2.5">
                <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <span>📝</span>
                    <span>Visit Summary &amp; Important Information</span>
                </span>

                <textarea
                    id="wrap-summary-input"
                    rows="3"
                    class="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm"
                    placeholder="Doctor's advice, diagnosis, instructions, test results, or next steps..."
                >${escapeHtml(existingWrap.summary || "")}</textarea>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Portal / Visit Summary Link (Optional)</label>
                        <input type="url" id="wrap-portal-link" value="${escapeHtml(existingWrap.portalLink || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="https://mychart...">
                    </div>
                    ${canLogMoney ? `
                        <div>
                            <label class="block text-[11px] font-semibold mb-1 muted-text">Copay / Visit Bill ($ Optional)</label>
                            <input type="number" step="0.01" min="0" id="wrap-copay-input" value="${escapeHtml(existingWrap.copay || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., 30.00">
                        </div>
                    ` : ""}
                </div>

                <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 pt-1">
                    <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input type="checkbox" id="wrap-save-note-cb" class="app-checkbox" checked>
                        <span>💌 Save summary card in Notes</span>
                    </label>
                    ${canLogMoney ? `
                        <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <input type="checkbox" id="wrap-log-copay-cb" class="app-checkbox" ${existingWrap.copay ? "" : "checked"}>
                            <span>🐷 Log copay in Money</span>
                        </label>
                    ` : ""}
                </div>
            </div>

            <!-- Action Footer -->
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wrap-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Close</button>
                <button type="submit" id="wrap-save-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Wrap-Up ✨</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-2xl",
        onMount: (bodyEl) => {
            const followToggle = bodyEl.querySelector("#wrap-followup-toggle");
            const followFields = bodyEl.querySelector("#wrap-followup-fields");
            const followDateInput = bodyEl.querySelector("#wrap-followup-date");
            const medsList = bodyEl.querySelector("#wrap-meds-list");

            followToggle?.addEventListener("change", () => {
                followFields?.classList.toggle("hidden", !followToggle.checked);
            });

            bodyEl.querySelectorAll(".wrapup-quick-date-btn").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const days = Number(btn.dataset.offsetDays || 0);
                    const months = Number(btn.dataset.offsetMonths || 0);
                    if (followDateInput) {
                        followDateInput.value = addOffsetToDateISO(baseDate, { days, months });
                    }
                    if (followToggle && !followToggle.checked) {
                        followToggle.checked = true;
                        followFields?.classList.remove("hidden");
                    }
                });
            });

            const bindRemoveButtons = () => {
                medsList?.querySelectorAll(".remove-med-row-btn").forEach((btn) => {
                    btn.onclick = () => {
                        const rows = medsList.querySelectorAll(".wrap-med-row");
                        if (rows.length <= 1) {
                            rows[0].querySelectorAll("input").forEach((i) => { i.value = ""; });
                            return;
                        }
                        btn.closest(".wrap-med-row")?.remove();
                    };
                });
            };
            bindRemoveButtons();

            bodyEl.querySelector("#wrap-add-med-btn")?.addEventListener("click", () => {
                medsList?.insertAdjacentHTML("beforeend", buildMedRowHtml());
                bindRemoveButtons();
                medsList?.lastElementChild?.querySelector(".med-name")?.focus();
            });

            bodyEl.querySelector("#wrap-cancel-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#appt-wrapup-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const saveBtn = bodyEl.querySelector("#wrap-save-btn");
                if (saveBtn) {
                    saveBtn.disabled = true;
                    saveBtn.textContent = "Saving...";
                }

                try {
                    const summary = bodyEl.querySelector("#wrap-summary-input")?.value.trim() || "";
                    const portalLink = bodyEl.querySelector("#wrap-portal-link")?.value.trim() || "";
                    const copayRaw = bodyEl.querySelector("#wrap-copay-input")?.value.trim() || "";
                    const copayVal = copayRaw ? parseFloat(copayRaw) : 0;

                    const measurements = {
                        weight: bodyEl.querySelector("#wrap-meas-weight")?.value.trim() || "",
                        height: bodyEl.querySelector("#wrap-meas-height")?.value.trim() || "",
                        headOrSize: bodyEl.querySelector("#wrap-meas-head")?.value.trim() || "",
                        vitals: bodyEl.querySelector("#wrap-meas-vitals")?.value.trim() || "",
                        extraLab: bodyEl.querySelector("#wrap-meas-lab")?.value.trim() || ""
                    };

                    const medications = [];
                    medsList?.querySelectorAll(".wrap-med-row").forEach((row) => {
                        const name = row.querySelector(".med-name")?.value.trim() || "";
                        const dosage = row.querySelector(".med-dosage")?.value.trim() || "";
                        const duration = row.querySelector(".med-duration")?.value.trim() || "";
                        if (name) {
                            medications.push({ name, dosage, duration });
                        }
                    });

                    const actionsTaken = [];

                    let followUpTaskId = existingWrap.followUpTaskId || "";
                    let followUpDate = existingWrap.followUpDate || "";
                    let followUpTime = existingWrap.followUpTime || "";

                    const bookFollowUp = Boolean(followToggle?.checked);
                    const nextDateVal = followDateInput?.value || "";
                    const nextTimeVal = bodyEl.querySelector("#wrap-followup-time")?.value || "";
                    const nextTitleVal = bodyEl.querySelector("#wrap-followup-title")?.value.trim() || defaultFollowUpTitle;

                    if (bookFollowUp && nextDateVal && (!existingWrap.followUpTaskId || nextDateVal !== existingWrap.followUpDate)) {
                        const clonedAppt = {
                            fname: appt.fname || "",
                            lname: appt.lname || "",
                            clinic: appt.clinic || "",
                            address: appt.address || task.location || "",
                            phone: getAppointmentPhone(appt),
                            contact: getAppointmentPhone(appt),
                            email: appt.email || "",
                            type: appt.type || "",
                            customType: appt.customType || "",
                            prepNotes: ""
                        };
                        const newApptRef = await addDoc(householdCol(state.householdId, "tasks"), {
                            title: nextTitleVal,
                            date: nextDateVal,
                            time: nextTimeVal,
                            category: "Appointment",
                            priority: task.priority || "medium",
                            location: clonedAppt.address,
                            profileId: task.profileId || "all",
                            completed: false,
                            subtasks: [],
                            appointment: clonedAppt,
                            previousAppointmentId: task.id,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        followUpTaskId = newApptRef.id;
                        followUpDate = nextDateVal;
                        followUpTime = nextTimeVal;
                        actionsTaken.push("Follow-up booked");
                    }

                    const addMedReminders = Boolean(bodyEl.querySelector("#wrap-med-reminder-cb")?.checked);
                    if (addMedReminders && medications.length > 0) {
                        const existingMedNames = new Set(existingMeds.map((m) => (m.name || "").toLowerCase()));
                        const newMeds = medications.filter((m) => !existingMedNames.has(m.name.toLowerCase()));
                        for (const med of newMeds) {
                            const detail = [med.dosage, med.duration].filter(Boolean).join(" • ");
                            await addDoc(householdCol(state.householdId, "reminders"), {
                                title: `💊 ${med.name}${detail ? ` (${detail})` : ""}`,
                                type: "health",
                                date: getTodayISO(),
                                recurring: "once",
                                profileId: task.profileId || "all",
                                completed: false,
                                notes: `From ${typeLabel} visit${provider ? ` with ${provider}` : ""}`,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                        }
                        if (newMeds.length > 0) {
                            actionsTaken.push(`${newMeds.length} med reminder${newMeds.length > 1 ? "s" : ""}`);
                        }
                    }

                    const logCopay = Boolean(canLogMoney && bodyEl.querySelector("#wrap-log-copay-cb")?.checked);
                    let copayLogged = Boolean(existingWrap.copayLogged);
                    if (logCopay && copayVal > 0 && !copayLogged) {
                        await addDoc(householdCol(state.householdId, "finance"), {
                            recordType: "expense",
                            title: `Copay — ${task.title || typeLabel}`,
                            amount: copayVal,
                            category: "Health / Medical",
                            date: task.date || getTodayISO(),
                            scope: "household",
                            ownerUid: state.userId,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        copayLogged = true;
                        actionsTaken.push("Copay logged");
                    }

                    let savedNoteId = existingWrap.savedNoteId || "";
                    const saveToNotes = Boolean(bodyEl.querySelector("#wrap-save-note-cb")?.checked);
                    const hasNoteContent = Boolean(
                        summary
                        || portalLink
                        || medications.length > 0
                        || Object.values(measurements).some(Boolean)
                        || followUpDate
                    );

                    if (saveToNotes && hasNoteContent) {
                        const lines = [];
                        lines.push(`Visit Type: ${typeLabel}${person ? ` (For ${person.name})` : ""}`);
                        if (provider || appt.clinic) {
                            lines.push(`Provider: ${[provider, appt.clinic].filter(Boolean).join(" — ")}`);
                        }
                        if (task.date) {
                            lines.push(`Date: ${formatDateShort(task.date)}${task.time ? ` at ${formatTime12h(task.time)}` : ""}`);
                        }

                        const measLines = [];
                        if (measurements.weight) measLines.push(`• Weight: ${measurements.weight}`);
                        if (measurements.height) measLines.push(`• Height / Length: ${measurements.height}`);
                        if (measurements.headOrSize) measLines.push(`• Head / Baby Size: ${measurements.headOrSize}`);
                        if (measurements.vitals) measLines.push(`• Vitals: ${measurements.vitals}`);
                        if (measurements.extraLab) measLines.push(`• Lab / Milestone: ${measurements.extraLab}`);
                        if (measLines.length > 0) {
                            lines.push("", "Measurements & Vitals:", ...measLines);
                        }

                        if (medications.length > 0) {
                            lines.push(
                                "",
                                "Medications & Supplements:",
                                ...medications.map((m) => `• ${m.name}${m.dosage ? ` — ${m.dosage}` : ""}${m.duration ? ` (${m.duration})` : ""}`)
                            );
                        }

                        if (summary) {
                            lines.push("", "Visit Notes & Instructions:", summary);
                        }

                        if (followUpDate) {
                            lines.push("", `Next Follow-Up: ${formatDateShort(followUpDate)}${followUpTime ? ` at ${formatTime12h(followUpTime)}` : ""}`);
                        }

                        if (portalLink) {
                            lines.push("", `Portal / Document Link: ${sanitizeHttpUrl(portalLink)}`);
                        }

                        const notePayload = {
                            title: `🩺 ${task.title || typeLabel} (${formatDateShort(task.date || getTodayISO())})`,
                            content: lines.join("\n"),
                            noteType: "note",
                            color: "sky",
                            isPrivate: false,
                            isVault: false,
                            profileId: task.profileId || "all",
                            linkedAppointmentId: task.id,
                            updatedAt: serverTimestamp()
                        };

                        if (savedNoteId) {
                            await updateDoc(householdDocRef(state.householdId, "notes", savedNoteId), notePayload);
                        } else {
                            const noteRef = await addDoc(householdCol(state.householdId, "notes"), {
                                ...notePayload,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                            savedNoteId = noteRef.id;
                        }
                        actionsTaken.push("Saved to Notes");
                    }

                    await updateDoc(householdDocRef(state.householdId, "tasks", task.id), {
                        completed: true,
                        completedAt: task.completedAt || new Date().toISOString(),
                        wrapUp: {
                            savedAt: new Date().toISOString(),
                            summary,
                            portalLink: portalLink ? sanitizeHttpUrl(portalLink) : "",
                            copay: copayVal || "",
                            copayLogged,
                            measurements,
                            medications,
                            followUpTaskId,
                            followUpDate,
                            followUpTime,
                            savedNoteId
                        }
                    });

                    closeModal();
                    createSparkleAnimation(window.innerWidth / 2, window.innerHeight / 2);
                    const msg = actionsTaken.length > 0
                        ? `Visit saved! (${actionsTaken.join(" • ")})`
                        : "Post-appointment wrap-up saved!";
                    showToast(msg, "success");

                    if (typeof onSaved === "function") onSaved();
                } catch (err) {
                    console.error("Wrap-Up save error:", err);
                    showToast("Could not save wrap-up. Please check permissions and try again.", "error");
                    if (saveBtn) {
                        saveBtn.disabled = false;
                        saveBtn.textContent = "Save Wrap-Up ✨";
                    }
                }
            });
        }
    });
}