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
    canEditModule,
    buildLocationMapUrl
} from "./state.js";

import {
    openModal,
    closeModal,
    showToast,
    createSparkleAnimation
} from "./ui-core.js";

import { renderAnimatedAvatar } from "./avatars.js";

import {
    MILESTONE_CATALOG,
    calculateAgeMonths,
    getAgeStage,
    parseWeightToLbs,
    parseVitalsString,
    getPreviousVisitMeasurements,
    renderCompactClinicalGaugesHtml,
    renderBloodPressureMatrixHtml,
    mountClinicalChart,
    destroyClinicalChart
} from "./medical-charts.js";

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

const NON_MEDICAL_TYPES = new Set([
    "Parent-Teacher Conference",
    "School Counseling / IEP",
    "Tutoring / Class",
    "Extracurricular / Recital",
    "Pet Grooming",
    "Home Repair / Technician",
    "Auto Service / Inspection",
    "Hair / Salon / Personal Care",
    "Client / Work Meeting",
    "Tax / Financial Advisor",
    "Legal / Notary",
    "Government / DMV / Permit"
]);

const STAGE_WRAPUP_CONFIG = {
    infant: {
        badge: "🍼 Baby & Infant Care",
        weightLabel: "Weight (lb / oz or kg)",
        weightPlaceholder: "e.g., 14 lb 6 oz",
        heightLabel: "Length (in or cm)",
        heightPlaceholder: "e.g., 24.5 in",
        headLabel: "Head Circumference",
        headPlaceholder: "e.g., 16.5 in",
        vitalsLabel: "Temp / Heart Rate / Notes",
        vitalsPlaceholder: "e.g., Temp 98.4°F • HR 128 bpm",
        labLabel: "Vaccine / Screening / Lab",
        labPlaceholder: "e.g., 4-mo vaccines given • ASQ passed",
        medPlaceholder: "e.g., Vitamin D3 drops, Simethicone",
        summaryPlaceholder: "Feeding intake, diaper/sleep notes, pediatric guidance, or next vaccines...",
        followUpChips: [
            { label: "+2 Wks", days: 14 },
            { label: "+1 Mo", months: 1 },
            { label: "+2 Mos", months: 2 },
            { label: "+3 Mos", months: 3 },
            { label: "+6 Mos", months: 6 }
        ]
    },
    toddler: {
        badge: "🧸 Toddler Wellness",
        weightLabel: "Weight (lb or kg)",
        weightPlaceholder: "e.g., 28.5 lbs",
        heightLabel: "Height (in or cm)",
        heightPlaceholder: "e.g., 35.0 in",
        headLabel: "Head / Shoe or Size Note",
        headPlaceholder: "e.g., 19.2 in or 7C shoe",
        vitalsLabel: "Temp / Vitals / Notes",
        vitalsPlaceholder: "e.g., Temp 98.6°F • BP/HR check",
        labLabel: "Screening / Vaccine / Note",
        labPlaceholder: "e.g., Fluoride varnish • Vision check",
        medPlaceholder: "e.g., Kids multivitamin, Allergy drops",
        summaryPlaceholder: "Nap/potty/meal notes, toddler milestones, provider advice...",
        followUpChips: [
            { label: "+1 Mo", months: 1 },
            { label: "+3 Mos", months: 3 },
            { label: "+6 Mos", months: 6 },
            { label: "+1 Yr", months: 12 }
        ]
    },
    child: {
        badge: "🎒 Kid & Teen Care",
        weightLabel: "Weight (lb or kg)",
        weightPlaceholder: "e.g., 78 lbs",
        heightLabel: "Height (in or ft/in)",
        heightPlaceholder: "e.g., 4 ft 11 in",
        headLabel: "Vision / Sports Form Note",
        headPlaceholder: "e.g., 20/20 • Camp/sports form signed",
        vitalsLabel: "Blood Pressure / Heart Rate",
        vitalsPlaceholder: "e.g., BP 108/68 • HR 76 bpm",
        labLabel: "Screenings / Vaccines / Labs",
        labPlaceholder: "e.g., Tdap booster • Dental cleaning",
        medPlaceholder: "e.g., Inhaler, Daily allergy med, Vitamin",
        summaryPlaceholder: "School/sports clearance, sleep/mood check, doctor instructions...",
        followUpChips: [
            { label: "+3 Mos", months: 3 },
            { label: "+6 Mos", months: 6 },
            { label: "+1 Yr", months: 12 }
        ]
    },
    prenatal: {
        badge: "🤰 Prenatal & Maternal Care",
        weightLabel: "Maternal Weight",
        weightPlaceholder: "e.g., 148 lbs",
        heightLabel: "Fundal Height / Measure",
        heightPlaceholder: "e.g., 24 cm",
        headLabel: "Gestational Week / Note",
        headPlaceholder: "e.g., 24w 3d • Ultrasound normal",
        vitalsLabel: "Blood Pressure & Baby HR (FHR)",
        vitalsPlaceholder: "e.g., BP 114/72 • FHR 146 bpm",
        labLabel: "Prenatal Lab / Urine / Scan",
        labPlaceholder: "e.g., Glucose test normal • Urine clear",
        medPlaceholder: "e.g., Prenatal DHA, Iron supplement, B6",
        summaryPlaceholder: "OB/midwife feedback, kick/movement notes, birth prep, lab results...",
        followUpChips: [
            { label: "+1 Wk", days: 7 },
            { label: "+2 Wks", days: 14 },
            { label: "+1 Mo", months: 1 }
        ]
    },
    adult: {
        badge: "✨ Adult Health & Wellness",
        weightLabel: "Weight",
        weightPlaceholder: "e.g., 152 lbs",
        heightLabel: "Height (Optional)",
        heightPlaceholder: "e.g., 5 ft 8 in",
        headLabel: "Screening / Referral Note",
        headPlaceholder: "e.g., Routine dental / eye / derm",
        vitalsLabel: "Blood Pressure & Heart Rate",
        vitalsPlaceholder: "e.g., BP 118/76 • HR 68 bpm",
        labLabel: "Lab Result (e.g., A1C 5.3 (4.0-5.6))",
        labPlaceholder: "e.g., LDL 95 (<100) or Vitamin D 42",
        medPlaceholder: "e.g., Prescription, Vitamin D, Magnesium",
        summaryPlaceholder: "Diagnosis, care plan, lifestyle guidance, or test follow-ups...",
        followUpChips: [
            { label: "+1 Mo", months: 1 },
            { label: "+3 Mos", months: 3 },
            { label: "+6 Mos", months: 6 },
            { label: "+1 Yr", months: 12 }
        ]
    },
    senior: {
        badge: "🌿 Senior & Caregiver Check",
        weightLabel: "Weight",
        weightPlaceholder: "e.g., 146 lbs",
        heightLabel: "Height / Mobility Note",
        heightPlaceholder: "e.g., Steady gait • Cane/walker note",
        headLabel: "Balance / Vision / Hearing",
        headPlaceholder: "e.g., Hearing aid checked • Low fall risk",
        vitalsLabel: "Blood Pressure & Resting HR",
        vitalsPlaceholder: "e.g., BP 122/74 • HR 66 bpm",
        labLabel: "Panel / Bone / Vaccine Note",
        labPlaceholder: "e.g., CMP/A1C reviewed • Shingles shot",
        medPlaceholder: "e.g., Med changes, 4-time pillbox updates",
        summaryPlaceholder: "Caregiver handoff notes, medication changes, mobility & comfort updates...",
        followUpChips: [
            { label: "+2 Wks", days: 14 },
            { label: "+1 Mo", months: 1 },
            { label: "+3 Mos", months: 3 },
            { label: "+6 Mos", months: 6 }
        ]
    },
    pet: {
        badge: "🐾 Pet Vet & Care Visit",
        weightLabel: "Pet Weight",
        weightPlaceholder: "e.g., 16.4 lbs",
        heightLabel: "Diet / Portion Note",
        heightPlaceholder: "e.g., 1.5 cups dry food/day",
        headLabel: "Vaccines / Preventatives",
        headPlaceholder: "e.g., Rabies updated • Flea/tick due",
        vitalsLabel: "Pet Temp / Exam Vitals",
        vitalsPlaceholder: "e.g., Temp 101.5°F • Teeth & ears clear",
        labLabel: "Lab / Heartworm / Fecal Note",
        labPlaceholder: "e.g., Annual heartworm check negative",
        medPlaceholder: "e.g., Heartworm chew, Ear drops, Joint chews",
        summaryPlaceholder: "Vet notes, diet or grooming instructions, upcoming booster dates...",
        followUpChips: [
            { label: "+1 Mo", months: 1 },
            { label: "+6 Mos", months: 6 },
            { label: "+1 Yr", months: 12 }
        ]
    }
};

const ALL_MILESTONE_ITEMS = [
    ...MILESTONE_CATALOG.pediatric,
    ...MILESTONE_CATALOG.child,
    ...MILESTONE_CATALOG.prenatal,
    ...MILESTONE_CATALOG.adult,
    ...MILESTONE_CATALOG.senior,
    ...MILESTONE_CATALOG.pet
];

function resolveMilestoneDisplay(entry) {
    const raw = String(entry || "").trim();
    if (!raw) return null;
    const hit = ALL_MILESTONE_ITEMS.find(
        (m) => m.id === raw || m.label.toLowerCase() === raw.toLowerCase()
    );
    if (hit) return { id: hit.id, label: hit.label, icon: hit.icon };
    return { id: raw, label: raw, icon: "⭐" };
}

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
        || (Array.isArray(w.milestones) && w.milestones.length > 0)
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
                <label class="block text-[11px] font-semibold mb-1 muted-text">Address / Meeting Link</label>
                <input
                    type="text"
                    name="${escapeHtml(prefix)}_address"
                    value="${escapeHtml(appt.address || "")}"
                    class="appt-address-input app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm"
                    placeholder="Street address, city, room/suite, or telehealth link"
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
    const person = getProfileById(task.profileId);

    const mapsHref = address ? buildLocationMapUrl(address) : "";
    const isDirectWebLink = /^https?:\/\//i.test(address)
        || /^(www\.|zoom\.us\/|meet\.google\.com\/|teams\.microsoft\.com\/)/i.test(address);
    const isMapLink = !isDirectWebLink
        || /google\.com\/maps|maps\.app\.goo\.gl|maps\.apple\.com|waze\.com/i.test(mapsHref);
    const locTitle = isMapLink ? "Open in Google Maps" : `Open link: ${address}`;
    const actionTitle = isMapLink ? "Directions in Google Maps" : `Open link: ${address}`;
    const telHref = sanitizeTelHref(phone);

    const meas = wrapUp?.measurements || {};
    const measurementTiles = [
        meas.weight     ? { icon: "⚖️", label: "Weight",        val: meas.weight } : null,
        meas.height     ? { icon: "📏", label: "Height / Size", val: meas.height } : null,
        meas.headOrSize ? { icon: "📌", label: "Detail",        val: meas.headOrSize } : null,
        meas.vitals     ? { icon: "❤️", label: "Vitals",        val: meas.vitals } : null,
        meas.extraLab   ? { icon: "🧪", label: "Lab / Check",   val: meas.extraLab } : null
    ].filter(Boolean);

    const wrapMeds = Array.isArray(wrapUp?.medications)
        ? wrapUp.medications.filter((m) => m && String(m.name || "").trim())
        : [];
    const wrapMilestones = Array.isArray(wrapUp?.milestones)
        ? wrapUp.milestones.map(resolveMilestoneDisplay).filter(Boolean)
        : [];
    const wrapSummary = String(wrapUp?.summary || "").trim();
    const wrapFollowDate = String(wrapUp?.followUpDate || "").trim();
    const wrapFollowTime = String(wrapUp?.followUpTime || "").trim();
    const wrapPortalLink = wrapUp?.portalLink ? sanitizeHttpUrl(wrapUp.portalLink) : "";
    const wrapCopayNum = wrapUp?.copay !== "" && wrapUp?.copay !== null && wrapUp?.copay !== undefined
        ? parseFloat(wrapUp.copay)
        : 0;
    const hasCopay = !Number.isNaN(wrapCopayNum) && wrapCopayNum > 0;

    let clinicalGaugesHtml = "";
    if (hasWrapUp && !compact) {
        const visitDate = task.date || (wrapUp?.savedAt ? wrapUp.savedAt.slice(0, 10) : "");
        const prevVisit = getPreviousVisitMeasurements(person, state.tasks || [], task.id, visitDate);
        clinicalGaugesHtml = renderCompactClinicalGaugesHtml({
            profile: person,
            visitDate,
            measurements: meas,
            previousVisit: prevVisit
        });
    }

    return `
        <div class="appt-detail-box space-y-2.5">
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
                        title="${hasWrapUp ? "Update visit summary, charts, vitals, meds & follow-up" : "Log post-appointment wrap-up tailored to age & visit type"}"
                    >
                        <span>${hasWrapUp ? "✨ Visit Logged • Edit" : "📋 Wrap-Up"}</span>
                    </button>
                ` : ""}
            </div>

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
                            <a href="${escapeHtml(mapsHref)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="font-semibold hover:underline break-words" title="${escapeHtml(locTitle)}">
                                ${isMapLink ? "📍" : "🔗"} ${escapeHtml(address)}
                            </a>
                        </p>
                    ` : ""}
                </div>
            ` : ""}

            ${(phone || email || address) ? `
                <div class="flex flex-wrap items-center gap-1.5">
                    ${phone ? `
                        <a href="tel:${escapeHtml(telHref)}" onclick="event.stopPropagation()" class="appt-action-link" title="Call ${escapeHtml(phone)}">
                            <span>📞</span><span>${escapeHtml(phone)}</span>
                        </a>
                    ` : ""}
                    ${email ? `
                        <a href="mailto:${encodeURIComponent(email)}" onclick="event.stopPropagation()" class="appt-action-link" title="Email ${escapeHtml(email)}">
                            <span>✉️</span><span class="truncate max-w-[200px]">${escapeHtml(email)}</span>
                        </a>
                    ` : ""}
                    ${address ? `
                        <a href="${escapeHtml(mapsHref)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="appt-action-link" title="${escapeHtml(actionTitle)}">
                            <span>${isMapLink ? "🗺️" : "🔗"}</span><span>${isMapLink ? "Directions ↗" : "Open Link ↗"}</span>
                        </a>
                    ` : ""}
                </div>
            ` : ""}

            ${prepNotes ? `
                <div class="rounded-xl px-3 py-2 border app-border" style="background: rgba(139, 92, 246, 0.11);">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-300 mb-0.5">💭 Prep Notes &amp; Questions to Ask</p>
                    <p class="text-xs secondary-text whitespace-pre-wrap break-words">${escapeHtml(prepNotes)}</p>
                </div>
            ` : ""}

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

                    ${clinicalGaugesHtml}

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

                    ${wrapMilestones.length > 0 ? `
                        <div class="space-y-1">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🌟 Milestones &amp; Checks (${wrapMilestones.length})</p>
                            <div class="flex flex-wrap gap-1.5">
                                ${wrapMilestones.map((ms) => `
                                    <span class="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-700 dark:text-emerald-200">
                                        ${ms.icon} ${escapeHtml(ms.label)}
                                    </span>
                                `).join("")}
                            </div>
                        </div>
                    ` : ""}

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

                    ${wrapSummary ? `
                        <div class="rounded-xl px-2.5 py-2 bg-white/55 dark:bg-black/25 border app-border">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text mb-0.5">📝 Visit Summary &amp; Instructions</p>
                            <p class="text-xs secondary-text whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(wrapSummary)}</p>
                        </div>
                    ` : ""}

                    ${(wrapFollowDate || hasCopay || wrapPortalLink) ? `
                        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                            ${wrapFollowDate ? `
                                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-700 dark:text-sky-300">
                                    📅 Follow-Up: ${escapeHtml(formatDateShort(wrapFollowDate))}${wrapFollowTime ? ` at ${escapeHtml(formatTime12h(wrapFollowTime))}` : ""}
                                </span>
                            ` : ""}
                            ${hasCopay ? `
                                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-700 dark:text-amber-300">
                                    💳 Copay / Fee: $${wrapCopayNum.toFixed(2)}
                                </span>
                            ` : ""}
                            ${wrapPortalLink ? `
                                <a href="${escapeHtml(wrapPortalLink)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="appt-action-link">
                                    <span>🔗</span><span>Visit Portal ↗</span>
                                </a>
                            ` : ""}
                        </div>
                    ` : ""}
                </div>
            ` : ""}
        </div>
    `;
}

export function openAppointmentWrapUpModal(task, { onSaved = null } = {}) {
    if (!task || !state.householdId) return;

    const appt = task.appointment || {};
    const existingWrap = task.wrapUp || {};
    const existingMeds = Array.isArray(existingWrap.medications) ? existingWrap.medications : [];
    const existingMeas = existingWrap.measurements || {};
    const existingMilestones = Array.isArray(existingWrap.milestones) ? existingWrap.milestones : [];
    const provider = getAppointmentProviderName(appt);
    const typeLabel = getAppointmentTypeLabel(appt);
    const person = getProfileById(task.profileId);
    const baseDate = task.date || getTodayISO();
    const defaultFollowUpDate = existingWrap.followUpDate || addOffsetToDateISO(baseDate, { months: 1 });
    const defaultFollowUpTitle = `Follow-Up: ${task.title || task.text || typeLabel}`;
    const canLogMoney = canEditModule("finance");

    const isNonMedical = NON_MEDICAL_TYPES.has(typeLabel);
    const rawStage = getAgeStage(person, baseDate);
    const stage = rawStage;
    const ageMonths = calculateAgeMonths(person?.dob, baseDate);
    const isPediatric = stage === "infant" || stage === "toddler" || stage === "child";
    const showHeadMetric = isPediatric && (ageMonths === null || ageMonths <= 36);

    const cfg = isNonMedical
        ? {
            badge: "📌 Service & Meeting Wrap-Up",
            weightLabel: "Cost / Quote / Metric",
            weightPlaceholder: "e.g., $185 or 12 hrs",
            heightLabel: "Reference / Mileage / Spec",
            heightPlaceholder: "e.g., 45,200 mi or Room 12",
            headLabel: "Status / Tag",
            headPlaceholder: "e.g., Completed / Approved",
            vitalsLabel: "Key Outcome / Check",
            vitalsPlaceholder: "e.g., Parts ordered • No issues",
            labLabel: "Document / Ref #",
            labPlaceholder: "e.g., Invoice #1042",
            medPlaceholder: "e.g., Part, supply, or action item",
            summaryPlaceholder: "Key takeaways, agreements, action items, or next steps...",
            followUpChips: [
                { label: "+1 Wk", days: 7 },
                { label: "+2 Wks", days: 14 },
                { label: "+1 Mo", months: 1 },
                { label: "+3 Mos", months: 3 },
                { label: "+6 Mos", months: 6 }
            ]
        }
        : (STAGE_WRAPUP_CONFIG[stage] || STAGE_WRAPUP_CONFIG.adult);

    const modalChartMetrics = isPediatric
        ? (showHeadMetric ? ["weight", "height", "head", "vitals"] : ["weight", "height", "vitals"])
        : stage === "pet"
            ? ["weight"]
            : ["vitals", "weight"];

    const milestoneCatalog = isNonMedical
        ? [
            { id: "action_items_clear", label: "Action Items Set",      ageLabel: "Today", icon: "✅" },
            { id: "docs_collected",     label: "Docs / Receipts Saved", ageLabel: "Today", icon: "📄" },
            { id: "next_step_booked",   label: "Next Step Scheduled",   ageLabel: "Plan",  icon: "📅" }
        ]
        : (MILESTONE_CATALOG[stage] || MILESTONE_CATALOG.adult);

    const selectedMilestones = new Set(existingMilestones.map((m) => String(m || "").trim()).filter(Boolean));
    const catalogIds = new Set(milestoneCatalog.map((m) => m.id));
    const customMilestones = Array.from(selectedMilestones).filter((m) => !catalogIds.has(m));
    const prevVisit = getPreviousVisitMeasurements(person, state.tasks || [], task.id, baseDate);

    const ageChipText = stage === "prenatal"
        ? "🤰 Expecting"
        : stage === "senior"
            ? "🌿 Senior (65+)"
            : stage === "pet"
                ? "🐾 Pet"
                : ageMonths !== null && isPediatric
                    ? (ageMonths <= 24 ? `${ageMonths} mos` : `${(ageMonths / 12).toFixed(1)} yrs`)
                    : "✨ Adult";

    const buildMedRowHtml = (med = {}) => `
        <div class="wrap-med-row subtle-card p-2.5 space-y-2">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input type="text" class="med-name app-input px-3 py-1.5 rounded-xl text-xs" placeholder="${escapeHtml(cfg.medPlaceholder)}" value="${escapeHtml(med.name || "")}">
                <input type="text" class="med-dosage app-input px-3 py-1.5 rounded-xl text-xs" placeholder="Dose / detail (e.g., 5ml 2x/day)" value="${escapeHtml(med.dosage || "")}">
                <div class="flex gap-1.5">
                    <input type="text" class="med-duration app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Duration (e.g., 10 days)" value="${escapeHtml(med.duration || "")}">
                    <button type="button" class="remove-med-row-btn icon-btn w-8 h-8 rounded-full text-rose-500 text-xs flex items-center justify-center flex-shrink-0" title="Remove">✕</button>
                </div>
            </div>
        </div>
    `;

    const metricTabLabel = {
        weight: stage === "pet" ? "🐾 Weight" : "⚖️ Weight",
        height: isPediatric && (ageMonths === null || ageMonths <= 24) ? "📏 Length" : "📏 Height",
        head:   "👶 Head",
        vitals: "🩺 Vitals"
    };

    const showClinicalChartBlock = !isNonMedical && Boolean(person);

    openModal(`📋 Post-Appointment Wrap-Up`, `
        <form id="appt-wrapup-form" class="space-y-4">

            <div class="subtle-card p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-3 min-w-0">
                    ${person ? renderAnimatedAvatar(person.avatar, { size: "md", photoUrl: person.photoUrl || "", name: person.name, interactive: false }) : ""}
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="appt-type-badge">🩺 ${escapeHtml(typeLabel)}</span>
                            <span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(cfg.badge)}</span>
                            ${person ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(person.name)} • ${escapeHtml(ageChipText)}</span>` : ""}
                        </div>
                        <p class="font-display font-extrabold text-sm sm:text-base mt-1 truncate">${escapeHtml(task.title || task.text || "Appointment")}</p>
                        <p class="text-xs muted-text truncate">
                            ${provider ? `With ${escapeHtml(provider)}` : ""}
                            ${appt.clinic ? ` • ${escapeHtml(appt.clinic)}` : ""}
                            ${task.date ? ` • ${escapeHtml(formatDateShort(task.date))}` : ""}
                        </p>
                    </div>
                </div>
            </div>

            <div class="appt-section-card space-y-3">
                <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <span>📏</span>
                    <span>${isNonMedical ? "Visit Details &amp; Key Figures" : "Measurements, Growth &amp; Vitals"}</span>
                </span>

                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">${escapeHtml(cfg.weightLabel)}</label>
                        <input type="text" id="wrap-meas-weight" value="${escapeHtml(existingMeas.weight || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="${escapeHtml(cfg.weightPlaceholder)}">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">${escapeHtml(cfg.heightLabel)}</label>
                        <input type="text" id="wrap-meas-height" value="${escapeHtml(existingMeas.height || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="${escapeHtml(cfg.heightPlaceholder)}">
                    </div>
                    <div class="col-span-2 sm:col-span-1">
                        <label class="block text-[11px] font-semibold mb-1 muted-text">${escapeHtml(cfg.headLabel)}</label>
                        <input type="text" id="wrap-meas-head" value="${escapeHtml(existingMeas.headOrSize || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="${escapeHtml(cfg.headPlaceholder)}">
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">${escapeHtml(cfg.vitalsLabel)}</label>
                        <input type="text" id="wrap-meas-vitals" value="${escapeHtml(existingMeas.vitals || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="${escapeHtml(cfg.vitalsPlaceholder)}">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">${escapeHtml(cfg.labLabel)}</label>
                        <input type="text" id="wrap-meas-lab" value="${escapeHtml(existingMeas.extraLab || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="${escapeHtml(cfg.labPlaceholder)}">
                    </div>
                </div>

                ${showClinicalChartBlock ? `
                    <div class="med-live-preview-box space-y-3">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                                <span>🏥</span>
                                <span>Live Comparison &amp; Curve</span>
                            </span>
                            <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[10px] font-bold">
                                ${modalChartMetrics.map((mk, idx) => `
                                    <button type="button" data-wrap-chart-metric="${mk}" class="px-2.5 py-0.5 rounded-full ${idx === 0 ? "btn-primary" : ""}">
                                        ${metricTabLabel[mk]}
                                    </button>
                                `).join("")}
                            </div>
                        </div>

                        <div id="wrap-live-gauges"></div>
                        <div id="wrap-live-bp-matrix"></div>

                        <div class="med-chart-canvas-wrap !h-48">
                            <canvas id="wrap-live-clinical-chart"></canvas>
                        </div>
                    </div>
                ` : ""}
            </div>

            <div class="appt-section-card space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                        <span>🌟</span>
                        <span>${isNonMedical ? "Checkpoints &amp; Outcomes" : `${escapeHtml(cfg.badge)} Milestones &amp; Checks`}</span>
                    </span>
                    <span id="wrap-ms-count" class="text-[10.5px] font-bold px-2 py-0.5 rounded-full app-pill">
                        ${selectedMilestones.size} selected
                    </span>
                </div>

                <div id="wrap-milestones-chips" class="flex flex-wrap gap-1.5">
                    ${milestoneCatalog.map((m) => `
                        <button type="button" data-ms-id="${escapeHtml(m.id)}" class="med-milestone-chip ${selectedMilestones.has(m.id) ? "active" : ""}">
                            <span>${m.icon}</span>
                            <span>${escapeHtml(m.label)}</span>
                            <span class="opacity-70 text-[9.5px]">(${escapeHtml(m.ageLabel)})</span>
                        </button>
                    `).join("")}
                    ${customMilestones.map((cm) => `
                        <button type="button" data-ms-id="${escapeHtml(cm)}" class="med-milestone-chip active">
                            <span>⭐</span>
                            <span>${escapeHtml(cm)}</span>
                        </button>
                    `).join("")}
                </div>

                <div class="flex gap-2 pt-0.5">
                    <input type="text" id="wrap-custom-milestone-input" class="app-input flex-1 px-3 py-1.5 rounded-full text-xs" placeholder="Add a custom checkpoint or milestone...">
                    <button type="button" id="wrap-add-custom-ms-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Add</button>
                </div>
            </div>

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
                        ${cfg.followUpChips.map((ch) => `
                            <button
                                type="button"
                                class="wrapup-quick-date-btn"
                                ${ch.days ? `data-offset-days="${ch.days}"` : `data-offset-months="${ch.months}"`}
                            >${escapeHtml(ch.label)}</button>
                        `).join("")}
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

            <div class="appt-section-card space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                        <span>💊</span>
                        <span>${isNonMedical ? "Action Items &amp; Supplies" : "Medications &amp; Supplements"}</span>
                    </span>
                    <button type="button" id="wrap-add-med-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">+ Add Row</button>
                </div>

                <div id="wrap-meds-list" class="space-y-2">
                    ${existingMeds.length > 0 ? existingMeds.map((m) => buildMedRowHtml(m)).join("") : buildMedRowHtml()}
                </div>

                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-0.5">
                    <input type="checkbox" id="wrap-med-reminder-cb" class="app-checkbox" checked>
                    <span>🔔 Also add reminders to Calendar / Reminders</span>
                </label>
            </div>

            <div class="appt-section-card space-y-2.5">
                <span class="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <span>📝</span>
                    <span>Visit Summary &amp; Important Information</span>
                </span>

                <textarea
                    id="wrap-summary-input"
                    rows="3"
                    class="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm"
                    placeholder="${escapeHtml(cfg.summaryPlaceholder)}"
                >${escapeHtml(existingWrap.summary || "")}</textarea>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Portal / Receipt / Doc Link (Optional)</label>
                        <input type="url" id="wrap-portal-link" value="${escapeHtml(existingWrap.portalLink || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="https://...">
                    </div>
                    ${canLogMoney ? `
                        <div>
                            <label class="block text-[11px] font-semibold mb-1 muted-text">Copay / Visit Bill ($ Optional)</label>
                            <input type="number" step="0.01" min="0" id="wrap-copay-input" value="${escapeHtml(existingWrap.copay || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., 30.00">
                        </div>
                    ` : ""}
                </div>

                <div class="flex flex-wrap items-center gap-3 pt-1">
                    <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input type="checkbox" id="wrap-save-note-cb" class="app-checkbox" checked>
                        <span>💌 Save summary in Notes</span>
                    </label>
                    ${person && !isNonMedical ? `
                        <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <input type="checkbox" id="wrap-sync-weight-cb" class="app-checkbox" checked>
                            <span>⚖️ Sync weight to ${escapeHtml(person.name)}'s curve</span>
                        </label>
                    ` : ""}
                    ${canLogMoney ? `
                        <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <input type="checkbox" id="wrap-log-copay-cb" class="app-checkbox" ${existingWrap.copay ? "" : "checked"}>
                            <span>🐷 Log copay in Money</span>
                        </label>
                    ` : ""}
                </div>
            </div>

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

            const liveGaugesEl = bodyEl.querySelector("#wrap-live-gauges");
            const liveBpEl = bodyEl.querySelector("#wrap-live-bp-matrix");
            const liveChartCanvas = bodyEl.querySelector("#wrap-live-clinical-chart");
            const msChipsBox = bodyEl.querySelector("#wrap-milestones-chips");
            const msCountEl = bodyEl.querySelector("#wrap-ms-count");
            const customMsInput = bodyEl.querySelector("#wrap-custom-milestone-input");

            let liveChartMetric = modalChartMetrics[0];
            let chartTimer = null;

            const readLiveMeasurements = () => ({
                weight: bodyEl.querySelector("#wrap-meas-weight")?.value.trim() || "",
                height: bodyEl.querySelector("#wrap-meas-height")?.value.trim() || "",
                headOrSize: bodyEl.querySelector("#wrap-meas-head")?.value.trim() || "",
                vitals: bodyEl.querySelector("#wrap-meas-vitals")?.value.trim() || "",
                extraLab: bodyEl.querySelector("#wrap-meas-lab")?.value.trim() || ""
            });

            const refreshLiveClinicalPreview = (immediateChart = false) => {
                if (!showClinicalChartBlock) return;
                const liveMeas = readLiveMeasurements();
                if (liveGaugesEl) {
                    const html = renderCompactClinicalGaugesHtml({
                        profile: person,
                        visitDate: baseDate,
                        measurements: liveMeas,
                        previousVisit: prevVisit
                    });
                    liveGaugesEl.innerHTML = html || `<p class="text-[11px] muted-text">Enter measurements or vitals above to see instant reference gauges &amp; comparisons.</p>`;
                }

                if (liveBpEl && stage !== "pet") {
                    const curVit = parseVitalsString(liveMeas.vitals);
                    const prevVit = parseVitalsString(prevVisit?.measurements?.vitals || "");
                    if (curVit.sys && curVit.dia) {
                        liveBpEl.innerHTML = renderBloodPressureMatrixHtml(curVit.sys, curVit.dia, prevVit.sys && prevVit.dia ? prevVit : null);
                    } else {
                        liveBpEl.innerHTML = "";
                    }
                }

                const drawChart = () => {
                    if (!liveChartCanvas) return;
                    const virtualTask = {
                        ...task,
                        date: baseDate,
                        wrapUp: {
                            ...existingWrap,
                            measurements: liveMeas,
                            milestones: Array.from(selectedMilestones)
                        }
                    };
                    const mergedTasks = (state.tasks || []).map((t) => (t.id === task.id ? virtualTask : t));
                    if (!mergedTasks.some((t) => t.id === task.id)) mergedTasks.push(virtualTask);

                    mountClinicalChart(liveChartCanvas, {
                        profile: person,
                        tasks: mergedTasks,
                        healthLogs: state.healthLogs || {},
                        metric: liveChartMetric
                    });
                };

                if (chartTimer) clearTimeout(chartTimer);
                if (immediateChart) {
                    drawChart();
                } else {
                    chartTimer = setTimeout(drawChart, 180);
                }
            };

            ["#wrap-meas-weight", "#wrap-meas-height", "#wrap-meas-head", "#wrap-meas-vitals", "#wrap-meas-lab"].forEach((sel) => {
                bodyEl.querySelector(sel)?.addEventListener("input", () => refreshLiveClinicalPreview(false));
            });

            bodyEl.querySelectorAll("[data-wrap-chart-metric]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    liveChartMetric = btn.dataset.wrapChartMetric;
                    bodyEl.querySelectorAll("[data-wrap-chart-metric]").forEach((b) => {
                        b.classList.toggle("btn-primary", b.dataset.wrapChartMetric === liveChartMetric);
                    });
                    refreshLiveClinicalPreview(true);
                });
            });

            const syncMilestoneCount = () => {
                if (msCountEl) msCountEl.textContent = `${selectedMilestones.size} selected`;
            };

            const bindMilestoneChip = (chipBtn) => {
                chipBtn.addEventListener("click", () => {
                    const id = chipBtn.dataset.msId;
                    if (!id) return;
                    if (selectedMilestones.has(id)) {
                        selectedMilestones.delete(id);
                        chipBtn.classList.remove("active");
                    } else {
                        selectedMilestones.add(id);
                        chipBtn.classList.add("active");
                    }
                    syncMilestoneCount();
                });
            };

            msChipsBox?.querySelectorAll("[data-ms-id]").forEach(bindMilestoneChip);

            const addCustomMilestone = () => {
                const val = String(customMsInput?.value || "").trim();
                if (!val) return;
                if (!selectedMilestones.has(val)) {
                    selectedMilestones.add(val);
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.dataset.msId = val;
                    btn.className = "med-milestone-chip active";
                    btn.innerHTML = `<span>⭐</span><span>${escapeHtml(val)}</span>`;
                    msChipsBox?.appendChild(btn);
                    bindMilestoneChip(btn);
                    syncMilestoneCount();
                }
                if (customMsInput) customMsInput.value = "";
            };

            bodyEl.querySelector("#wrap-add-custom-ms-btn")?.addEventListener("click", addCustomMilestone);
            customMsInput?.addEventListener("keydown", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomMilestone();
                }
            });

            refreshLiveClinicalPreview(true);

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

            bodyEl.querySelector("#wrap-cancel-btn")?.addEventListener("click", () => {
                destroyClinicalChart(liveChartCanvas);
                closeModal();
            });

            bodyEl.querySelector("#appt-wrapup-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const saveBtn = bodyEl.querySelector("#wrap-save-btn");
                if (saveBtn) {
                    saveBtn.disabled = true;
                    saveBtn.textContent = "Saving...";
                }

                const summary = bodyEl.querySelector("#wrap-summary-input")?.value.trim() || "";
                const portalLink = bodyEl.querySelector("#wrap-portal-link")?.value.trim() || "";
                const copayRaw = bodyEl.querySelector("#wrap-copay-input")?.value.trim() || "";
                const copayVal = copayRaw ? parseFloat(copayRaw) : 0;
                const measurements = readLiveMeasurements();
                const milestonesList = Array.from(selectedMilestones);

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
                const skippedSyncs = [];

                let followUpTaskId = existingWrap.followUpTaskId || "";
                let followUpDate = existingWrap.followUpDate || "";
                let followUpTime = existingWrap.followUpTime || "";

                const bookFollowUp = Boolean(followToggle?.checked);
                const nextDateVal = followDateInput?.value || "";
                const nextTimeVal = bodyEl.querySelector("#wrap-followup-time")?.value || "";
                const nextTitleVal = bodyEl.querySelector("#wrap-followup-title")?.value.trim() || defaultFollowUpTitle;

                if (bookFollowUp && nextDateVal && (!existingWrap.followUpTaskId || nextDateVal !== existingWrap.followUpDate)) {
                    try {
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
                    } catch (err) {
                        console.error("[Wrap-Up] Failed step: follow-up (tasks):", err);
                        skippedSyncs.push("Follow-Up");
                    }
                }

                const addMedReminders = Boolean(bodyEl.querySelector("#wrap-med-reminder-cb")?.checked);
                if (addMedReminders && medications.length > 0) {
                    try {
                        const existingMedNames = new Set(existingMeds.map((m) => (m.name || "").toLowerCase()));
                        const newMeds = medications.filter((m) => !existingMedNames.has(m.name.toLowerCase()));
                        for (const med of newMeds) {
                            const detail = [med.dosage, med.duration].filter(Boolean).join(" • ");
                            await addDoc(householdCol(state.householdId, "reminders"), {
                                title: `🔔 ${med.name}${detail ? ` (${detail})` : ""}`,
                                type: isNonMedical ? "family_event" : "health",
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
                            actionsTaken.push(`${newMeds.length} reminder${newMeds.length > 1 ? "s" : ""}`);
                        }
                    } catch (err) {
                        console.error("[Wrap-Up] Failed step: medication reminders (reminders):", err);
                        skippedSyncs.push("Reminders");
                    }
                }

                const syncWeight = Boolean(person && !isNonMedical && bodyEl.querySelector("#wrap-sync-weight-cb")?.checked);
                const parsedW = syncWeight ? parseWeightToLbs(measurements.weight) : null;
                if (syncWeight && parsedW && person?.id) {
                    try {
                        const wDate = baseDate || getTodayISO();
                        const existingHist = Array.isArray(person.weightHistory) ? person.weightHistory : [];
                        const alreadyLogged = existingHist.some((h) => h.date === wDate && String(h.note || "").includes(task.title || ""));
                        if (!alreadyLogged) {
                            await updateDoc(householdDocRef(state.householdId, "profiles", person.id), {
                                weightHistory: [
                                    ...existingHist,
                                    {
                                        value: String(parsedW.lbs),
                                        unit: "lbs",
                                        date: wDate,
                                        note: `Wrap-Up: ${task.title || typeLabel}`
                                    }
                                ],
                                updatedAt: serverTimestamp()
                            });
                            actionsTaken.push("Weight synced");
                        }
                    } catch (err) {
                        console.error("[Wrap-Up] Failed step: weight sync:", err);
                        skippedSyncs.push("Weight Curve");
                    }
                }

                const logCopay = Boolean(canLogMoney && bodyEl.querySelector("#wrap-log-copay-cb")?.checked);
                let copayLogged = Boolean(existingWrap.copayLogged);
                if (logCopay && copayVal > 0 && !copayLogged) {
                    try {
                        await addDoc(householdCol(state.householdId, "finance"), {
                            recordType: "expense",
                            title: `Copay — ${task.title || typeLabel}`,
                            amount: copayVal,
                            category: "Healthcare & Meds",
                            date: task.date || getTodayISO(),
                            scope: "household",
                            ownerUid: state.userId,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        copayLogged = true;
                        actionsTaken.push("Copay logged");
                    } catch (err) {
                        console.error("[Wrap-Up] Failed step: copay (finance):", err);
                        skippedSyncs.push("Copay");
                    }
                }

                let savedNoteId = existingWrap.savedNoteId || "";
                const saveToNotes = Boolean(bodyEl.querySelector("#wrap-save-note-cb")?.checked);
                const hasNoteContent = Boolean(
                    summary
                    || portalLink
                    || medications.length > 0
                    || milestonesList.length > 0
                    || Object.values(measurements).some(Boolean)
                    || followUpDate
                );

                if (saveToNotes && hasNoteContent) {
                    try {
                        const lines = [];
                        lines.push(`Visit Type: ${typeLabel}${person ? ` (For ${person.name} • ${ageChipText})` : ""}`);
                        if (provider || appt.clinic) {
                            lines.push(`Provider: ${[provider, appt.clinic].filter(Boolean).join(" — ")}`);
                        }
                        if (task.date) {
                            lines.push(`Date: ${formatDateShort(task.date)}${task.time ? ` at ${formatTime12h(task.time)}` : ""}`);
                        }

                        const measLines = [];
                        if (measurements.weight) measLines.push(`• ${cfg.weightLabel}: ${measurements.weight}`);
                        if (measurements.height) measLines.push(`• ${cfg.heightLabel}: ${measurements.height}`);
                        if (measurements.headOrSize) measLines.push(`• ${cfg.headLabel}: ${measurements.headOrSize}`);
                        if (measurements.vitals) measLines.push(`• ${cfg.vitalsLabel}: ${measurements.vitals}`);
                        if (measurements.extraLab) measLines.push(`• ${cfg.labLabel}: ${measurements.extraLab}`);
                        if (measLines.length > 0) {
                            lines.push("", "Details & Measurements:", ...measLines);
                        }

                        if (milestonesList.length > 0) {
                            const msLabels = milestonesList
                                .map(resolveMilestoneDisplay)
                                .filter(Boolean)
                                .map((m) => `• ${m.label}`);
                            lines.push("", "Milestones & Checks:", ...msLabels);
                        }

                        if (medications.length > 0) {
                            lines.push(
                                "",
                                "Medications / Action Items:",
                                ...medications.map((m) => `• ${m.name}${m.dosage ? ` — ${m.dosage}` : ""}${m.duration ? ` (${m.duration})` : ""}`)
                            );
                        }

                        if (summary) {
                            lines.push("", "Visit Summary & Notes:", summary);
                        }

                        if (followUpDate) {
                            lines.push("", `Next Follow-Up: ${formatDateShort(followUpDate)}${followUpTime ? ` at ${formatTime12h(followUpTime)}` : ""}`);
                        }

                        if (portalLink) {
                            lines.push("", `Link: ${sanitizeHttpUrl(portalLink)}`);
                        }

                        const notePayload = {
                            title: `📋 ${task.title || typeLabel} (${formatDateShort(task.date || getTodayISO())})`,
                            content: lines.join("\n"),
                            noteType: "note",
                            color: "sky",
                            isPrivate: false,
                            isVault: false,
                            profileId: task.profileId || "all",
                            linkedAppointmentId: task.id,
                            updatedAt: serverTimestamp()
                        };

                        const noteStillExists = Boolean(
                            savedNoteId
                            && Array.isArray(state.notes)
                            && state.notes.some((n) => n.id === savedNoteId && n._storage !== "private")
                        );

                        if (noteStillExists) {
                            try {
                                await updateDoc(householdDocRef(state.householdId, "notes", savedNoteId), notePayload);
                            } catch (_) {
                                const noteRef = await addDoc(householdCol(state.householdId, "notes"), {
                                    ...notePayload,
                                    createdBy: state.userId,
                                    createdAt: serverTimestamp()
                                });
                                savedNoteId = noteRef.id;
                            }
                        } else {
                            const noteRef = await addDoc(householdCol(state.householdId, "notes"), {
                                ...notePayload,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                            savedNoteId = noteRef.id;
                        }
                        actionsTaken.push("Saved to Notes");
                    } catch (err) {
                        console.error("[Wrap-Up] Failed step: summary note (notes):", err);
                        skippedSyncs.push("Notes");
                    }
                }

                try {
                    await updateDoc(householdDocRef(state.householdId, "tasks", task.id), {
                        completed: true,
                        completedAt: task.completedAt || new Date().toISOString(),
                        updatedAt: serverTimestamp(),
                        wrapUp: {
                            savedAt: new Date().toISOString(),
                            stage,
                            summary,
                            portalLink: portalLink ? sanitizeHttpUrl(portalLink) : "",
                            copay: copayVal || "",
                            copayLogged,
                            measurements,
                            milestones: milestonesList,
                            medications,
                            followUpTaskId,
                            followUpDate,
                            followUpTime,
                            savedNoteId
                        }
                    });

                    destroyClinicalChart(liveChartCanvas);
                    closeModal();
                    createSparkleAnimation(window.innerWidth / 2, window.innerHeight / 2);

                    if (skippedSyncs.length > 0) {
                        showToast(`Wrap-Up saved! (Skipped: ${skippedSyncs.join(", ")})`, "warning");
                    } else {
                        const msg = actionsTaken.length > 0
                            ? `Visit saved! (${actionsTaken.join(" • ")})`
                            : "Post-appointment wrap-up saved!";
                        showToast(msg, "success");
                    }

                    if (typeof onSaved === "function") onSaved();
                } catch (err) {
                    console.error("[Wrap-Up] Failed step: update appointment (tasks):", err);
                    showToast(`Could not save wrap-up (${err?.code || "permission error"}).`, "error");
                    if (saveBtn) {
                        saveBtn.disabled = false;
                        saveBtn.textContent = "Save Wrap-Up ✨";
                    }
                }
            });
        }
    });
}
