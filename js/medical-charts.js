import { escapeHtml, formatDateShort } from "./state.js";

const WHO_WEIGHT_LBS = [
    [0,  5.5,  6.4,  7.3,  8.3,  9.3],
    [1,  7.7,  8.8,  9.9, 11.1, 12.3],
    [2,  9.7, 10.8, 12.1, 13.5, 14.9],
    [3, 11.1, 12.4, 13.8, 15.4, 16.9],
    [4, 12.3, 13.7, 15.2, 16.9, 18.6],
    [6, 14.1, 15.6, 17.4, 19.4, 21.4],
    [9, 15.9, 17.6, 19.6, 21.9, 24.2],
    [12, 17.2, 19.1, 21.2, 23.8, 26.3],
    [15, 18.4, 20.4, 22.7, 25.5, 28.3],
    [18, 19.5, 21.6, 24.1, 27.0, 30.0],
    [24, 21.4, 23.8, 26.8, 30.1, 33.5]
];

const CDC_WEIGHT_LBS = [
    [24,  21.4,  23.8,  26.8,  30.1,  33.5],
    [36,  25.0,  27.9,  31.4,  35.5,  39.8],
    [48,  28.4,  31.8,  35.9,  41.0,  46.5],
    [60,  31.9,  35.8,  40.6,  46.8,  53.8],
    [72,  35.6,  40.1,  45.8,  53.3,  62.0],
    [96,  43.8,  49.8,  57.6,  68.5,  81.5],
    [120, 53.5,  61.5,  72.2,  87.5, 106.0],
    [144, 66.5,  77.2,  91.5, 111.5, 134.0],
    [168, 83.5,  96.5, 113.0, 136.0, 162.0],
    [192, 98.0, 112.0, 130.0, 155.0, 183.0],
    [216, 106.0, 120.5, 139.0, 165.0, 194.0]
];

const WHO_HEIGHT_IN = [
    [0,  18.2, 18.9, 19.6, 20.4, 21.1],
    [1,  20.0, 20.7, 21.5, 22.2, 23.0],
    [2,  21.4, 22.1, 22.9, 23.7, 24.4],
    [3,  22.5, 23.3, 24.1, 24.9, 25.7],
    [4,  23.4, 24.2, 25.0, 25.9, 26.7],
    [6,  24.9, 25.7, 26.6, 27.5, 28.4],
    [9,  26.6, 27.4, 28.4, 29.4, 30.3],
    [12, 28.0, 28.9, 29.9, 31.0, 32.0],
    [15, 29.2, 30.2, 31.3, 32.4, 33.5],
    [18, 30.3, 31.4, 32.5, 33.7, 34.8],
    [24, 32.3, 33.4, 34.6, 35.9, 37.2]
];

const CDC_HEIGHT_IN = [
    [24,  32.3, 33.4, 34.6, 35.9, 37.2],
    [36,  35.1, 36.3, 37.6, 39.0, 40.3],
    [48,  37.7, 39.0, 40.4, 41.9, 43.3],
    [60,  40.0, 41.4, 43.0, 44.6, 46.1],
    [72,  42.2, 43.8, 45.4, 47.1, 48.7],
    [96,  46.5, 48.2, 50.1, 52.0, 53.8],
    [120, 50.3, 52.2, 54.4, 56.6, 58.7],
    [144, 54.2, 56.4, 59.0, 61.6, 64.0],
    [168, 58.6, 60.8, 63.4, 66.1, 68.5],
    [192, 60.8, 63.0, 65.8, 68.6, 71.1],
    [216, 61.4, 63.7, 66.6, 69.5, 72.1]
];

const WHO_HEAD_IN = [
    [0,  12.6, 13.0, 13.5, 14.0, 14.4],
    [1,  13.7, 14.1, 14.6, 15.1, 15.5],
    [2,  14.4, 14.9, 15.4, 15.9, 16.4],
    [3,  15.0, 15.5, 16.0, 16.5, 17.0],
    [4,  15.4, 15.9, 16.4, 16.9, 17.4],
    [6,  16.1, 16.6, 17.1, 17.6, 18.2],
    [9,  16.8, 17.3, 17.8, 18.3, 18.9],
    [12, 17.2, 17.7, 18.2, 18.8, 19.3],
    [15, 17.5, 18.0, 18.5, 19.1, 19.7],
    [18, 17.7, 18.2, 18.8, 19.4, 20.0],
    [24, 18.1, 18.6, 19.2, 19.8, 20.4],
    [36, 18.5, 19.0, 19.6, 20.2, 20.8]
];

export const MILESTONE_CATALOG = {
    pediatric: [
        { id: "social_smile",  label: "First Social Smile",    ageLabel: "2m",     targetMonth: 2,  icon: "😊", keywords: ["smile", "smiling", "coo"] },
        { id: "head_steady",   label: "Holds Head Steady",     ageLabel: "4m",     targetMonth: 4,  icon: "🧸", keywords: ["head steady", "tummy time", "head control"] },
        { id: "rolling_over",  label: "Rolling Over",          ageLabel: "4–6m",   targetMonth: 5,  icon: "🌀", keywords: ["roll", "rolling"] },
        { id: "sitting_up",    label: "Sits Without Support",  ageLabel: "6–7m",   targetMonth: 7,  icon: "🎀", keywords: ["sit", "sitting"] },
        { id: "solids_start",  label: "Started Solid Foods",   ageLabel: "6m",     targetMonth: 6,  icon: "🥑", keywords: ["solid", "puree", "finger food"] },
        { id: "crawling",      label: "Crawling / Scooting",   ageLabel: "8–10m",  targetMonth: 9,  icon: "🐛", keywords: ["crawl", "scoot", "pull to stand"] },
        { id: "first_words",   label: "First Words",           ageLabel: "12m",    targetMonth: 12, icon: "💬", keywords: ["first word", "mama", "dada", "talking", "babbl"] },
        { id: "first_steps",   label: "First Independent Steps", ageLabel: "12–15m", targetMonth: 13, icon: "👣", keywords: ["walk", "first step", "standing"] },
        { id: "two_word",      label: "2-Word Phrases",        ageLabel: "18–24m", targetMonth: 20, icon: "✨", keywords: ["phrase", "two word", "2-word", "sentence"] },
        { id: "jumping_run",   label: "Running & Jumping",     ageLabel: "24–30m", targetMonth: 26, icon: "🌟", keywords: ["run", "jump", "kick", "climb"] },
        { id: "potty_ready",   label: "Potty Training Step",   ageLabel: "24–36m", targetMonth: 30, icon: "🏆", keywords: ["potty", "toilet"] }
    ],
    child: [
        { id: "vision_screen",   label: "Vision Screening",       ageLabel: "Annual", targetMonth: 48,  icon: "👀", keywords: ["vision", "eye", "20/20"] },
        { id: "hearing_screen",  label: "Hearing Screening",      ageLabel: "Annual", targetMonth: 48,  icon: "👂", keywords: ["hearing", "ear"] },
        { id: "dental_visit",    label: "Dental Checkup",         ageLabel: "6 mos",  targetMonth: 48,  icon: "🦷", keywords: ["dental", "dentist", "teeth", "cavity"] },
        { id: "school_vaccines", label: "School / Booster Shots", ageLabel: "4–12y",  targetMonth: 60,  icon: "🛡️", keywords: ["vaccine", "shot", "immuniz", "booster", "tdap", "hpv"] },
        { id: "scoliosis_check", label: "Posture / Scoliosis",    ageLabel: "Preteen",targetMonth: 120, icon: "🧍", keywords: ["scoliosis", "spine", "posture"] },
        { id: "growth_spurt",    label: "Healthy Growth Spurt",   ageLabel: "Yearly", targetMonth: 84,  icon: "📏", keywords: ["growth spurt", "growing well", "percentile"] },
        { id: "sports_physical", label: "Sports / School Form",   ageLabel: "Yearly", targetMonth: 108, icon: "🏅", keywords: ["physical", "sports", "clearance"] }
    ],
    prenatal: [
        { id: "dating_scan",     label: "First / Dating Scan",    ageLabel: "8–12w",  targetMonth: 0, icon: "🤰", keywords: ["dating", "first ultrasound", "viability"] },
        { id: "heartbeat_ok",    label: "Baby Heartbeat Checked", ageLabel: "Visit",  targetMonth: 0, icon: "💗", keywords: ["fhr", "heartbeat", "doppler"] },
        { id: "anatomy_scan",    label: "Anatomy Scan",           ageLabel: "20w",    targetMonth: 0, icon: "🖼️", keywords: ["anatomy", "20 week"] },
        { id: "glucose_screen",  label: "Glucose Screening",      ageLabel: "24–28w", targetMonth: 0, icon: "🧪", keywords: ["glucose", "gdm", "sugar test"] },
        { id: "tdap_prenatal",   label: "Prenatal Vaccines",      ageLabel: "27–36w", targetMonth: 0, icon: "🛡️", keywords: ["tdap", "rsv", "flu", "vaccine"] },
        { id: "gbs_screen",      label: "Group B Strep Check",    ageLabel: "35–37w", targetMonth: 0, icon: "✅", keywords: ["gbs", "group b", "strep"] },
        { id: "birth_plan",      label: "Birth Plan Reviewed",    ageLabel: "3rd Tri",targetMonth: 0, icon: "📝", keywords: ["birth plan", "hospital bag", "delivery"] }
    ],
    adult: [
        { id: "annual_physical", label: "Annual Wellness Exam",   ageLabel: "Yearly", targetMonth: 0, icon: "🩺", keywords: ["annual", "physical", "checkup", "wellness"] },
        { id: "blood_panel",     label: "Routine Blood Panel",    ageLabel: "Yearly", targetMonth: 0, icon: "🧪", keywords: ["lab", "blood", "iron", "cholesterol", "a1c", "vitamin d", "cbc"] },
        { id: "dental_clean",    label: "Dental Cleaning",        ageLabel: "6 mos",  targetMonth: 0, icon: "🦷", keywords: ["dental", "dentist", "cleaning"] },
        { id: "vision_exam",     label: "Vision / Eye Exam",      ageLabel: "1–2y",   targetMonth: 0, icon: "👓", keywords: ["vision", "eye", "optometrist"] },
        { id: "bp_healthy",      label: "Healthy BP Logged",      ageLabel: "Visit",  targetMonth: 0, icon: "❤️", keywords: ["bp", "blood pressure", "normal bp"] },
        { id: "skin_check",      label: "Skin / Mole Check",      ageLabel: "Yearly", targetMonth: 0, icon: "☀️", keywords: ["skin", "derm", "mole"] },
        { id: "vaccine_up",      label: "Seasonal Vaccine",       ageLabel: "Yearly", targetMonth: 0, icon: "🛡️", keywords: ["flu", "vaccine", "booster", "shot"] }
    ],
    senior: [
        { id: "med_review",      label: "Med & Pillbox Review",   ageLabel: "Visit",  targetMonth: 0, icon: "💊", keywords: ["med review", "medication", "pillbox", "reconcil"] },
        { id: "balance_check",   label: "Balance / Fall Check",   ageLabel: "Yearly", targetMonth: 0, icon: "🚶", keywords: ["balance", "fall", "mobility", "gait"] },
        { id: "bone_dexa",       label: "Bone Density (DEXA)",    ageLabel: "Screen", targetMonth: 0, icon: "🦴", keywords: ["dexa", "bone", "osteoporosis"] },
        { id: "vision_hear_sr",  label: "Vision & Hearing",       ageLabel: "Yearly", targetMonth: 0, icon: "👓", keywords: ["vision", "hearing", "cataract", "audiology"] },
        { id: "senior_labs",     label: "Annual Blood Panel",     ageLabel: "Yearly", targetMonth: 0, icon: "🧪", keywords: ["lab", "a1c", "cholesterol", "kidney", "cbc"] },
        { id: "senior_vaccines", label: "Flu / RSV / Shingles",   ageLabel: "Yearly", targetMonth: 0, icon: "🛡️", keywords: ["shingles", "pneumonia", "rsv", "flu", "vaccine"] },
        { id: "memory_check",    label: "Memory & Cognitive",     ageLabel: "Yearly", targetMonth: 0, icon: "🧠", keywords: ["memory", "cognitive", "wellness"] }
    ],
    pet: [
        { id: "pet_exam",        label: "Annual Wellness Exam",   ageLabel: "Yearly", targetMonth: 0, icon: "🐾", keywords: ["exam", "checkup", "vet"] },
        { id: "pet_rabies",      label: "Rabies / Core Vaccine",  ageLabel: "1–3y",   targetMonth: 0, icon: "🛡️", keywords: ["rabies", "dhpp", "fvrcp", "vaccine", "bordetella"] },
        { id: "pet_flea",        label: "Flea, Tick & Heartworm", ageLabel: "Monthly",targetMonth: 0, icon: "🦟", keywords: ["flea", "tick", "heartworm", "prevent"] },
        { id: "pet_dental",      label: "Dental & Gum Check",     ageLabel: "Yearly", targetMonth: 0, icon: "🦷", keywords: ["dental", "teeth", "cleaning"] },
        { id: "pet_weight_ok",   label: "Healthy Weight Check",   ageLabel: "Visit",  targetMonth: 0, icon: "⚖️", keywords: ["weight", "diet", "healthy"] }
    ]
};

export function calculateAgeMonths(dobIso, refDateIso = "") {
    if (!dobIso || !/^\d{4}-\d{2}-\d{2}/.test(dobIso)) return null;
    const ref = refDateIso && /^\d{4}-\d{2}-\d{2}/.test(refDateIso)
        ? new Date(`${refDateIso.slice(0, 10)}T12:00:00`)
        : new Date();
    const dob = new Date(`${dobIso.slice(0, 10)}T12:00:00`);
    const diffDays = (ref.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays < -7) return null;
    return Math.max(0, Math.round((diffDays / 30.4375) * 10) / 10);
}

export function getAgeStage(profile, refDateIso = "") {
    const stages = Array.isArray(profile?.lifeStages) ? profile.lifeStages : [];
    const mods = Array.isArray(profile?.enabledModules) ? profile.enabledModules : [];
    const role = String(profile?.role || profile?.relationship || "").toLowerCase();

    if (role === "pet" || stages.includes("pet") || mods.includes("pet_vet") || mods.includes("pet_feeding")) {
        return "pet";
    }
    if (stages.includes("pregnant") || mods.includes("pregnancy_tracker")) {
        return "prenatal";
    }

    const months = calculateAgeMonths(profile?.dob, refDateIso);
    if (months !== null) {
        if (months <= 24) return "infant";
        if (months <= 60) return "toddler";
        if (months <= 216) return "child";
        if (months >= 780) return "senior";
        return "adult";
    }

    if (stages.includes("newborn_baby") || stages.includes("baby") || stages.includes("infant")) return "infant";
    if (stages.includes("toddler")) return "toddler";
    if (stages.includes("preschool") || stages.includes("school_age") || stages.includes("child") || stages.includes("teenager") || stages.includes("teen") || role === "child") return "child";
    if (stages.includes("older_adult") || stages.includes("senior") || stages.includes("retired") || mods.includes("elder_mobility")) return "senior";
    return "adult";
}

function getSexScale(profile, metric) {
    const raw = String(profile?.gender || profile?.sex || "").toLowerCase();
    if (!raw) return 1;
    const isBoy = raw === "male" || raw === "boy" || raw === "m";
    const isGirl = raw === "female" || raw === "girl" || raw === "f";
    if (!isBoy && !isGirl) return 1;
    if (metric === "weight") return isBoy ? 1.03 : 0.97;
    if (metric === "height") return isBoy ? 1.012 : 0.988;
    if (metric === "head")   return isBoy ? 1.015 : 0.985;
    return 1;
}

export function parseWeightToLbs(raw) {
    if (raw === null || raw === undefined) return null;
    const str = String(raw).trim().toLowerCase();
    if (!str) return null;

    const lbOz = str.match(/(\d+(?:\.\d+)?)\s*(?:lb|lbs|pound|pounds)\s*(?:and\s*)?(\d+(?:\.\d+)?)\s*(?:oz|ounce|ounces)/i);
    if (lbOz) {
        const lbs = parseFloat(lbOz[1]) + parseFloat(lbOz[2]) / 16;
        return { lbs: Math.round(lbs * 100) / 100, kg: Math.round((lbs / 2.20462) * 100) / 100, display: String(raw).trim() };
    }

    const kgMatch = str.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilogram)/i);
    if (kgMatch) {
        const kg = parseFloat(kgMatch[1]);
        const lbs = kg * 2.20462;
        return { lbs: Math.round(lbs * 100) / 100, kg: Math.round(kg * 100) / 100, display: String(raw).trim() };
    }

    const numMatch = str.match(/(\d+(?:\.\d+)?)/);
    if (!numMatch) return null;
    const lbs = parseFloat(numMatch[1]);
    if (Number.isNaN(lbs) || lbs <= 0) return null;
    return { lbs: Math.round(lbs * 100) / 100, kg: Math.round((lbs / 2.20462) * 100) / 100, display: String(raw).trim() };
}

export function parseLengthToInches(raw) {
    if (raw === null || raw === undefined) return null;
    const str = String(raw).trim().toLowerCase();
    if (!str) return null;

    const ftIn = str.match(/(\d+)\s*(?:ft|feet|')\s*(\d+(?:\.\d+)?)\s*(?:in|inch|inches|")?/i);
    if (ftIn) {
        const inches = parseInt(ftIn[1], 10) * 12 + parseFloat(ftIn[2]);
        return { inches: Math.round(inches * 100) / 100, cm: Math.round(inches * 2.54 * 10) / 10, display: String(raw).trim() };
    }

    const cmMatch = str.match(/(\d+(?:\.\d+)?)\s*(?:cm|centimeter)/i);
    if (cmMatch) {
        const cm = parseFloat(cmMatch[1]);
        const inches = cm / 2.54;
        return { inches: Math.round(inches * 100) / 100, cm: Math.round(cm * 10) / 10, display: String(raw).trim() };
    }

    const numMatch = str.match(/(\d+(?:\.\d+)?)/);
    if (!numMatch) return null;
    const val = parseFloat(numMatch[1]);
    if (Number.isNaN(val) || val <= 0) return null;
    const inches = val > 85 ? val / 2.54 : val;
    return { inches: Math.round(inches * 100) / 100, cm: Math.round(inches * 2.54 * 10) / 10, display: String(raw).trim() };
}

export function parseHeadToInches(raw) {
    if (raw === null || raw === undefined) return null;
    const str = String(raw).trim().toLowerCase();
    if (!str) return null;

    const cmMatch = str.match(/(\d+(?:\.\d+)?)\s*cm/i);
    if (cmMatch) {
        const cm = parseFloat(cmMatch[1]);
        const inches = cm / 2.54;
        return { inches: Math.round(inches * 100) / 100, cm: Math.round(cm * 10) / 10, display: String(raw).trim() };
    }

    const inMatch = str.match(/(\d+(?:\.\d+)?)\s*(?:in|inch|")/i);
    if (inMatch) {
        const inches = parseFloat(inMatch[1]);
        return { inches: Math.round(inches * 100) / 100, cm: Math.round(inches * 2.54 * 10) / 10, display: String(raw).trim() };
    }

    const numMatch = str.match(/(\d+(?:\.\d+)?)/);
    if (!numMatch) return null;
    const val = parseFloat(numMatch[1]);
    if (Number.isNaN(val) || val <= 0 || val > 65) return null;
    const inches = val > 26 ? val / 2.54 : val;
    return { inches: Math.round(inches * 100) / 100, cm: Math.round(inches * 2.54 * 10) / 10, display: String(raw).trim() };
}

export function parseVitalsString(raw) {
    const str = String(raw || "");
    const out = { sys: null, dia: null, hr: null, tempF: null, spo2: null };
    if (!str.trim()) return out;

    const bpMatch = str.match(/(?:bp[:\s]*)?(\d{2,3})\s*\/\s*(\d{2,3})/i);
    if (bpMatch) {
        const sys = parseInt(bpMatch[1], 10);
        const dia = parseInt(bpMatch[2], 10);
        if (sys >= 60 && sys <= 240 && dia >= 35 && dia <= 150) {
            out.sys = sys;
            out.dia = dia;
        }
    }

    const hrMatch = str.match(/(?:hr|fhr|heart\s*rate|pulse)[:\s]*(\d{2,3})|(\d{2,3})\s*bpm/i);
    if (hrMatch) {
        const hr = parseInt(hrMatch[1] || hrMatch[2], 10);
        if (hr >= 35 && hr <= 220) out.hr = hr;
    }

    const tempMatch = str.match(/(?:temp[:\s]*)?(\d{2,3}(?:\.\d+)?)\s*°?\s*(f|c)\b/i);
    if (tempMatch) {
        const v = parseFloat(tempMatch[1]);
        const unit = tempMatch[2].toLowerCase();
        const f = unit === "c" ? (v * 9) / 5 + 32 : v;
        if (f >= 92 && f <= 108) out.tempF = Math.round(f * 10) / 10;
    }

    const spo2Match = str.match(/(?:spo2|o2|oxygen)[:\s]*(\d{2,3})\s*%?/i);
    if (spo2Match) {
        const sp = parseInt(spo2Match[1], 10);
        if (sp >= 70 && sp <= 100) out.spo2 = sp;
    }

    return out;
}

export function parseLabRangeString(raw) {
    const str = String(raw || "").trim();
    if (!str) return null;
    const match = str.match(/([a-zA-Z0-9\s/-]+?)[:\s]+(\d+(?:\.\d+)?)\s*([a-zA-Z/%]*)\s*(?:\(|\[|ref[:\s]*)(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)/i);
    if (!match) return null;
    const label = match[1].trim();
    const val = parseFloat(match[2]);
    const unit = (match[3] || "").trim();
    const low = parseFloat(match[4]);
    const high = parseFloat(match[5]);
    if (Number.isNaN(val) || Number.isNaN(low) || Number.isNaN(high) || high <= low) return null;
    return { label, val, unit, low, high };
}

function getReferenceTable(metric, ageMonths) {
    if (metric === "head") return WHO_HEAD_IN;
    if (metric === "height") return ageMonths <= 24 ? WHO_HEIGHT_IN : CDC_HEIGHT_IN;
    return ageMonths <= 24 ? WHO_WEIGHT_LBS : CDC_WEIGHT_LBS;
}

function interpolateTableAtMonth(table, month, scale = 1) {
    const m = Math.max(table[0][0], Math.min(table[table.length - 1][0], month));
    for (let i = 0; i < table.length - 1; i++) {
        const a = table[i];
        const b = table[i + 1];
        if (m >= a[0] && m <= b[0]) {
            const ratio = b[0] === a[0] ? 0 : (m - a[0]) / (b[0] - a[0]);
            const lerp = (idx) => Math.round((a[idx] + (b[idx] - a[idx]) * ratio) * scale * 100) / 100;
            return { p3: lerp(1), p15: lerp(2), p50: lerp(3), p85: lerp(4), p97: lerp(5) };
        }
    }
    const last = table[table.length - 1];
    return {
        p3:  Math.round(last[1] * scale * 100) / 100,
        p15: Math.round(last[2] * scale * 100) / 100,
        p50: Math.round(last[3] * scale * 100) / 100,
        p85: Math.round(last[4] * scale * 100) / 100,
        p97: Math.round(last[5] * scale * 100) / 100
    };
}

function toOrdinal(n) {
    const num = Math.round(n);
    const mod100 = num % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
    const last = num % 10;
    if (last === 1) return `${num}st`;
    if (last === 2) return `${num}nd`;
    if (last === 3) return `${num}rd`;
    return `${num}th`;
}

export function estimateGrowthPercentile(value, metric, ageMonths, profile = null) {
    if (value === null || value === undefined || ageMonths === null || ageMonths === undefined) return null;
    if (metric === "head" && ageMonths > 36) return null;
    if (ageMonths > 216) return null;

    const table = getReferenceTable(metric, ageMonths);
    const scale = getSexScale(profile, metric);
    const ref = interpolateTableAtMonth(table, ageMonths, scale);

    const anchors = [
        { p: 3,  v: ref.p3 },
        { p: 15, v: ref.p15 },
        { p: 50, v: ref.p50 },
        { p: 85, v: ref.p85 },
        { p: 97, v: ref.p97 }
    ];

    let pct = 50;
    if (value <= anchors[0].v) {
        const span = Math.max(0.5, anchors[1].v - anchors[0].v);
        pct = Math.max(1, 3 - ((anchors[0].v - value) / span) * 2);
    } else if (value >= anchors[4].v) {
        const span = Math.max(0.5, anchors[4].v - anchors[3].v);
        pct = Math.min(99, 97 + ((value - anchors[4].v) / span) * 2);
    } else {
        for (let i = 0; i < anchors.length - 1; i++) {
            if (value >= anchors[i].v && value <= anchors[i + 1].v) {
                const t = (value - anchors[i].v) / Math.max(0.01, anchors[i + 1].v - anchors[i].v);
                pct = anchors[i].p + t * (anchors[i + 1].p - anchors[i].p);
                break;
            }
        }
    }

    const rounded = Math.max(1, Math.min(99, Math.round(pct)));
    let zone = "healthy";
    let zoneLabel = "Tracking On Curve";
    let badgeCls = "med-badge-healthy";

    if (rounded < 5) {
        zone = "low";
        zoneLabel = "Below 5th %";
        badgeCls = "med-badge-warn";
    } else if (rounded > 95) {
        zone = "high";
        zoneLabel = "Above 95th %";
        badgeCls = "med-badge-info";
    } else if (rounded >= 15 && rounded <= 85) {
        zone = "healthy";
        zoneLabel = "Typical Average Band";
        badgeCls = "med-badge-healthy";
    } else {
        zone = "edge";
        zoneLabel = "Healthy Curve Range";
        badgeCls = "med-badge-healthy";
    }

    return {
        pct: rounded,
        ordinal: `${toOrdinal(rounded)} %`,
        zone,
        zoneLabel,
        badgeCls,
        standard: ageMonths <= 24 ? "WHO 0–24m" : "CDC 2–18y",
        ...ref
    };
}

export function evaluateBloodPressure(sys, dia) {
    if (!sys || !dia) return null;
    if (sys < 120 && dia < 80) {
        return { level: "normal", label: "Normal", badgeCls: "med-badge-healthy", color: "#10b981", pctPos: Math.max(8, Math.min(48, ((sys - 85) / 80) * 100)) };
    }
    if (sys >= 120 && sys <= 129 && dia < 80) {
        return { level: "elevated", label: "Elevated", badgeCls: "med-badge-warn", color: "#f59e0b", pctPos: 58 };
    }
    if ((sys >= 130 && sys <= 139) || (dia >= 80 && dia <= 89)) {
        return { level: "stage1", label: "Stage 1 High", badgeCls: "med-badge-alert", color: "#f97316", pctPos: 74 };
    }
    return { level: "stage2", label: "Stage 2 High", badgeCls: "med-badge-alert", color: "#ef4444", pctPos: 90 };
}

export function evaluateHeartRate(hr, ageMonths = null) {
    if (!hr) return null;
    let low = 60;
    let high = 100;
    let group = "Adult Avg";
    if (ageMonths !== null) {
        if (ageMonths <= 12)      { low = 100; high = 160; group = "Infant Avg"; }
        else if (ageMonths <= 36) { low = 90;  high = 150; group = "Toddler Avg"; }
        else if (ageMonths <= 144){ low = 70;  high = 120; group = "Child Avg"; }
    }
    const minAxis = Math.max(30, low - 30);
    const maxAxis = high + 35;
    const pctPos = Math.max(4, Math.min(96, ((hr - minAxis) / (maxAxis - minAxis)) * 100));
    const healthyStart = ((low - minAxis) / (maxAxis - minAxis)) * 100;
    const healthyWidth = ((high - low) / (maxAxis - minAxis)) * 100;

    let label = "In Range";
    let badgeCls = "med-badge-healthy";
    if (hr < low)       { label = "Below Avg"; badgeCls = "med-badge-info"; }
    else if (hr > high) { label = "Above Avg"; badgeCls = "med-badge-warn"; }

    return { hr, low, high, group, label, badgeCls, pctPos, healthyStart, healthyWidth };
}

export function evaluateTemperature(tempF) {
    if (!tempF) return null;
    const minAxis = 95.0;
    const maxAxis = 103.5;
    const pctPos = Math.max(4, Math.min(96, ((tempF - minAxis) / (maxAxis - minAxis)) * 100));
    const healthyStart = ((97.0 - minAxis) / (maxAxis - minAxis)) * 100;
    const healthyWidth = ((99.5 - 97.0) / (maxAxis - minAxis)) * 100;

    let label = "Normal";
    let badgeCls = "med-badge-healthy";
    if (tempF < 97.0)       { label = "Low"; badgeCls = "med-badge-info"; }
    else if (tempF >= 100.4){ label = "Fever"; badgeCls = "med-badge-alert"; }
    else if (tempF > 99.5)  { label = "Elevated"; badgeCls = "med-badge-warn"; }

    return { tempF, low: 97.0, high: 99.5, label, badgeCls, pctPos, healthyStart, healthyWidth };
}

export function evaluateBmi(weightLbs, heightIn) {
    if (!weightLbs || !heightIn || heightIn < 36) return null;
    const bmi = Math.round(((weightLbs / (heightIn * heightIn)) * 703) * 10) / 10;
    if (bmi < 10 || bmi > 60) return null;

    const minAxis = 14;
    const maxAxis = 36;
    const pctPos = Math.max(4, Math.min(96, ((bmi - minAxis) / (maxAxis - minAxis)) * 100));
    const healthyStart = ((18.5 - minAxis) / (maxAxis - minAxis)) * 100;
    const healthyWidth = ((24.9 - 18.5) / (maxAxis - minAxis)) * 100;

    let label = "Healthy";
    let badgeCls = "med-badge-healthy";
    if (bmi < 18.5)      { label = "Underweight"; badgeCls = "med-badge-info"; }
    else if (bmi >= 30)  { label = "Elevated"; badgeCls = "med-badge-alert"; }
    else if (bmi >= 25)  { label = "Above Avg"; badgeCls = "med-badge-warn"; }

    return { bmi, low: 18.5, high: 24.9, label, badgeCls, pctPos, healthyStart, healthyWidth };
}

export function collectProfileClinicalSeries(profile, tasks = [], healthLogs = {}) {
    const pid = profile?.id || null;
    const visits = [];

    (tasks || []).forEach((t) => {
        if (!t || !t.wrapUp) return;
        if (pid && t.profileId && t.profileId !== "all" && t.profileId !== pid) return;
        const m = t.wrapUp.measurements || {};
        const date = (t.date || (t.wrapUp.savedAt ? t.wrapUp.savedAt.slice(0, 10) : "")).slice(0, 10);
        if (!date) return;

        const w = parseWeightToLbs(m.weight);
        const h = parseLengthToInches(m.height);
        const hd = parseHeadToInches(m.headOrSize);
        const vit = parseVitalsString(m.vitals);
        const lab = parseLabRangeString(m.extraLab);
        const ageMonths = calculateAgeMonths(profile?.dob, date);

        visits.push({
            id: t.id,
            source: "wrapup",
            date,
            title: t.title || t.text || "Visit",
            ageMonths,
            weightLbs: w?.lbs || null,
            weightDisplay: w?.display || "",
            heightIn: h?.inches || null,
            heightDisplay: h?.display || "",
            headIn: hd?.inches || null,
            headDisplay: hd?.display || "",
            vitals: vit,
            vitalsRaw: m.vitals || "",
            extraLab: m.extraLab || "",
            parsedLab: lab,
            milestones: Array.isArray(t.wrapUp.milestones) ? t.wrapUp.milestones : [],
            summary: t.wrapUp.summary || ""
        });
    });

    const wrapUpDates = new Set(visits.map((v) => v.date));
    (profile?.weightHistory || []).forEach((wh, idx) => {
        const date = String(wh.date || "").slice(0, 10);
        if (!date || wrapUpDates.has(date)) return;
        const parsed = parseWeightToLbs(`${wh.value} ${wh.unit || "lbs"}`);
        if (!parsed) return;
        visits.push({
            id: `wh_${idx}_${date}`,
            source: "weightHistory",
            date,
            title: wh.note || "Weight Check",
            ageMonths: calculateAgeMonths(profile?.dob, date),
            weightLbs: parsed.lbs,
            weightDisplay: `${wh.value} ${wh.unit || "lbs"}`,
            heightIn: null,
            heightDisplay: "",
            headIn: null,
            headDisplay: "",
            vitals: { sys: null, dia: null, hr: null, tempF: null, spo2: null },
            vitalsRaw: "",
            extraLab: "",
            parsedLab: null,
            milestones: [],
            summary: ""
        });
    });

    Object.values(healthLogs || {}).forEach((doc) => {
        if (!doc || !doc.vitals) return;
        if (pid && doc.profileId && doc.profileId !== pid) return;
        const weekStart = doc.weekId;
        if (!weekStart || !/^\d{4}-\d{2}-\d{2}/.test(weekStart)) return;
        const dayOrder = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
        Object.entries(doc.vitals).forEach(([dk, vObj]) => {
            const offset = dayOrder.indexOf(dk);
            if (offset < 0 || !vObj) return;
            const sys = parseInt(vObj.bpSys, 10) || null;
            const dia = parseInt(vObj.bpDia, 10) || null;
            const hr = parseInt(vObj.restingHr, 10) || null;
            const tempF = parseFloat(vObj.tempF) || null;
            if (!sys && !hr && !tempF) return;

            const base = new Date(`${weekStart}T12:00:00`);
            base.setDate(base.getDate() + offset);
            const iso = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
            if (wrapUpDates.has(iso)) return;

            visits.push({
                id: `hl_${weekStart}_${dk}`,
                source: "healthLog",
                date: iso,
                title: "Daily Vitals Log",
                ageMonths: calculateAgeMonths(profile?.dob, iso),
                weightLbs: null,
                weightDisplay: "",
                heightIn: null,
                heightDisplay: "",
                headIn: null,
                headDisplay: "",
                vitals: { sys, dia, hr, tempF, spo2: null },
                vitalsRaw: "",
                extraLab: "",
                parsedLab: null,
                milestones: [],
                summary: ""
            });
        });
    });

    visits.sort((a, b) => a.date.localeCompare(b.date));
    return visits;
}

export function getPreviousVisitMeasurements(profile, tasks = [], currentTaskId = "", currentDate = "") {
    const pid = profile?.id || null;
    const prevList = (tasks || [])
        .filter((t) => {
            if (!t || !t.wrapUp || t.id === currentTaskId) return false;
            if (pid && t.profileId && t.profileId !== "all" && t.profileId !== pid) return false;
            if (currentDate && t.date && t.date > currentDate) return false;
            return true;
        })
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    if (prevList.length === 0) return null;
    const prev = prevList[0];
    return {
        title: prev.title || prev.text || "Last Visit",
        date: prev.date || "",
        measurements: prev.wrapUp?.measurements || {}
    };
}

function renderEkgPulseSvg() {
    return `
        <svg class="med-ekg-svg" viewBox="0 0 64 20" fill="none" aria-hidden="true">
            <path class="med-ekg-path" d="M2 10 H16 L21 4 L26 17 L32 2 L37 14 L41 10 H62" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    `;
}

function renderReferenceBulletGauge({
    icon,
    label,
    valueText,
    badgeText,
    badgeCls,
    pctPos,
    healthyStart,
    healthyWidth,
    rangeCaption,
    deltaHtml = "",
    showEkg = false
}) {
    const clampedPin = Math.max(4, Math.min(96, Math.round(pctPos)));
    const hStart = Math.max(0, Math.min(92, Math.round(healthyStart)));
    const hWidth = Math.max(8, Math.min(100 - hStart, Math.round(healthyWidth)));

    return `
        <div class="med-gauge-card">
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                    <span class="text-xs">${icon}</span>
                    <span class="text-[11px] font-extrabold truncate">${escapeHtml(label)}</span>
                    ${showEkg ? `<span class="text-rose-500 flex-shrink-0">${renderEkgPulseSvg()}</span>` : ""}
                </div>
                <div class="flex items-center gap-1.5 flex-shrink-0">
                    ${deltaHtml}
                    <span class="med-status-badge ${badgeCls}">${escapeHtml(badgeText)}</span>
                </div>
            </div>

            <div class="flex items-baseline justify-between gap-2 mt-1">
                <span class="font-display text-sm font-extrabold">${escapeHtml(valueText)}</span>
                <span class="text-[10px] font-semibold muted-text truncate">${escapeHtml(rangeCaption)}</span>
            </div>

            <div class="med-bullet-track mt-1.5">
                <div class="med-bullet-healthy-zone" style="left:${hStart}%; width:${hWidth}%;"></div>
                <div class="med-bullet-pin" style="left:${clampedPin}%;"></div>
            </div>
        </div>
    `;
}

function formatDeltaChip(diff, unit, invertGood = false) {
    if (diff === null || diff === undefined || Math.abs(diff) < 0.05) return "";
    const rounded = Math.round(diff * 10) / 10;
    const arrow = rounded > 0 ? "▲" : "▼";
    const sign = rounded > 0 ? "+" : "";
    const cls = invertGood
        ? (rounded < 0 ? "med-delta-good" : "med-delta-warn")
        : "med-delta-good";
    return `<span class="med-delta-chip ${cls}">${arrow} ${sign}${rounded} ${escapeHtml(unit)}</span>`;
}

export function renderCompactClinicalGaugesHtml({
    profile = null,
    visitDate = "",
    measurements = {},
    previousVisit = null
} = {}) {
    const m = measurements || {};
    const prevM = previousVisit?.measurements || {};
    const ageMonths = calculateAgeMonths(profile?.dob, visitDate);
    const stage = getAgeStage(profile, visitDate);
    const isPediatric = stage === "infant" || stage === "toddler" || stage === "child";

    const w = parseWeightToLbs(m.weight);
    const h = parseLengthToInches(m.height);
    const hd = parseHeadToInches(m.headOrSize);
    const vit = parseVitalsString(m.vitals);
    const lab = parseLabRangeString(m.extraLab);

    const prevW = parseWeightToLbs(prevM.weight);
    const prevH = parseLengthToInches(prevM.height);
    const prevHd = parseHeadToInches(prevM.headOrSize);
    const prevVit = parseVitalsString(prevM.vitals);

    const gauges = [];

    if (w && isPediatric && ageMonths !== null && ageMonths <= 216) {
        const p = estimateGrowthPercentile(w.lbs, "weight", ageMonths, profile);
        if (p) {
            const delta = prevW ? formatDeltaChip(w.lbs - prevW.lbs, "lb") : "";
            gauges.push(renderReferenceBulletGauge({
                icon: "⚖️",
                label: "Weight vs. Avg",
                valueText: `${w.display}`,
                badgeText: `${p.ordinal}`,
                badgeCls: p.badgeCls,
                pctPos: p.pct,
                healthyStart: 15,
                healthyWidth: 70,
                rangeCaption: `${p.standard} • Avg ${p.p50} lb`,
                deltaHtml: delta
            }));
        }
    }

    if (h && isPediatric && ageMonths !== null && ageMonths <= 216) {
        const p = estimateGrowthPercentile(h.inches, "height", ageMonths, profile);
        if (p) {
            const delta = prevH ? formatDeltaChip(h.inches - prevH.inches, "in") : "";
            gauges.push(renderReferenceBulletGauge({
                icon: "📏",
                label: ageMonths <= 24 ? "Length vs. Avg" : "Height vs. Avg",
                valueText: `${h.display}`,
                badgeText: `${p.ordinal}`,
                badgeCls: p.badgeCls,
                pctPos: p.pct,
                healthyStart: 15,
                healthyWidth: 70,
                rangeCaption: `${p.standard} • Avg ${p.p50} in`,
                deltaHtml: delta
            }));
        }
    }

    if (hd && ageMonths !== null && ageMonths <= 36) {
        const p = estimateGrowthPercentile(hd.inches, "head", ageMonths, profile);
        if (p) {
            const delta = prevHd ? formatDeltaChip(hd.inches - prevHd.inches, "in") : "";
            gauges.push(renderReferenceBulletGauge({
                icon: "👶",
                label: "Head Size vs. Avg",
                valueText: `${hd.display}`,
                badgeText: `${p.ordinal}`,
                badgeCls: p.badgeCls,
                pctPos: p.pct,
                healthyStart: 15,
                healthyWidth: 70,
                rangeCaption: `WHO • Avg ${p.p50} in`,
                deltaHtml: delta
            }));
        }
    }

    if (w && h && !isPediatric && stage !== "prenatal" && stage !== "pet") {
        const bmiEval = evaluateBmi(w.lbs, h.inches);
        if (bmiEval) {
            const delta = prevW ? formatDeltaChip(w.lbs - prevW.lbs, "lb") : "";
            gauges.push(renderReferenceBulletGauge({
                icon: "⚖️",
                label: "Body Mass Index (BMI)",
                valueText: `${bmiEval.bmi} BMI (${w.display})`,
                badgeText: bmiEval.label,
                badgeCls: bmiEval.badgeCls,
                pctPos: bmiEval.pctPos,
                healthyStart: bmiEval.healthyStart,
                healthyWidth: bmiEval.healthyWidth,
                rangeCaption: "Healthy Avg: 18.5 – 24.9",
                deltaHtml: delta
            }));
        }
    }

    if (vit.sys && vit.dia && stage !== "pet") {
        const bp = evaluateBloodPressure(vit.sys, vit.dia);
        const delta = prevVit.sys ? formatDeltaChip(vit.sys - prevVit.sys, "sys", true) : "";
        gauges.push(renderReferenceBulletGauge({
            icon: "🩺",
            label: "Blood Pressure",
            valueText: `${vit.sys}/${vit.dia} mmHg`,
            badgeText: bp.label,
            badgeCls: bp.badgeCls,
            pctPos: bp.pctPos,
            healthyStart: 12,
            healthyWidth: 40,
            rangeCaption: stage === "prenatal" ? "AHA Normal: <120/80 (Check OB target)" : "AHA Normal: <120/80",
            deltaHtml: delta
        }));
    }

    if (vit.hr && stage !== "pet") {
        const hrEval = evaluateHeartRate(vit.hr, ageMonths);
        gauges.push(renderReferenceBulletGauge({
            icon: "❤️",
            label: stage === "prenatal" ? "Heart Rate / FHR" : "Heart Rate",
            valueText: `${vit.hr} bpm`,
            badgeText: hrEval.label,
            badgeCls: hrEval.badgeCls,
            pctPos: hrEval.pctPos,
            healthyStart: hrEval.healthyStart,
            healthyWidth: hrEval.healthyWidth,
            rangeCaption: `${hrEval.group}: ${hrEval.low}–${hrEval.high} bpm`,
            showEkg: true
        }));
    }

    if (vit.tempF && stage !== "pet") {
        const tempEval = evaluateTemperature(vit.tempF);
        gauges.push(renderReferenceBulletGauge({
            icon: "🌡️",
            label: "Body Temperature",
            valueText: `${vit.tempF}°F`,
            badgeText: tempEval.label,
            badgeCls: tempEval.badgeCls,
            pctPos: tempEval.pctPos,
            healthyStart: tempEval.healthyStart,
            healthyWidth: tempEval.healthyWidth,
            rangeCaption: "Normal: 97.0 – 99.5°F"
        }));
    }

    if (lab) {
        const span = Math.max(1, lab.high - lab.low);
        const minA = lab.low - span * 0.45;
        const maxA = lab.high + span * 0.45;
        const pctPos = Math.max(4, Math.min(96, ((lab.val - minA) / (maxA - minA)) * 100));
        const hStart = ((lab.low - minA) / (maxA - minA)) * 100;
        const hWidth = ((lab.high - lab.low) / (maxA - minA)) * 100;
        const inRange = lab.val >= lab.low && lab.val <= lab.high;
        gauges.push(renderReferenceBulletGauge({
            icon: "🧪",
            label: lab.label,
            valueText: `${lab.val}${lab.unit ? ` ${lab.unit}` : ""}`,
            badgeText: inRange ? "In Range" : (lab.val < lab.low ? "Low" : "High"),
            badgeCls: inRange ? "med-badge-healthy" : "med-badge-warn",
            pctPos,
            healthyStart: hStart,
            healthyWidth: hWidth,
            rangeCaption: `Lab Ref: ${lab.low} – ${lab.high}${lab.unit ? ` ${lab.unit}` : ""}`
        }));
    }

    if (gauges.length === 0) return "";

    return `
        <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text flex items-center gap-1">
                    <span>📊</span>
                    <span>Clinical Comparison vs. Average</span>
                </span>
                ${previousVisit ? `<span class="text-[10px] font-semibold muted-text">vs. ${escapeHtml(formatDateShort(previousVisit.date))}</span>` : ""}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${gauges.join("")}
            </div>
        </div>
    `;
}

export function renderBloodPressureMatrixHtml(sys, dia, prevBp = null) {
    const bp = evaluateBloodPressure(sys, dia);
    const mapX = (d) => Math.max(5, Math.min(95, ((d - 55) / (105 - 55)) * 100));
    const mapY = (s) => Math.max(5, Math.min(95, 100 - ((s - 85) / (165 - 85)) * 100));

    const curLeft = sys && dia ? mapX(dia) : null;
    const curTop = sys && dia ? mapY(sys) : null;
    const prevLeft = prevBp?.sys && prevBp?.dia ? mapX(prevBp.dia) : null;
    const prevTop = prevBp?.sys && prevBp?.dia ? mapY(prevBp.sys) : null;

    return `
        <div class="med-bp-card space-y-2">
            <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold flex items-center gap-1.5">
                    <span>🩺</span>
                    <span>Blood Pressure Quadrant (AHA)</span>
                </span>
                ${bp
                    ? `<span class="med-status-badge ${bp.badgeCls}">${sys}/${dia} • ${escapeHtml(bp.label)}</span>`
                    : `<span class="text-[10.5px] font-semibold muted-text">Log BP in Wrap-Up or Vitals</span>`
                }
            </div>

            <div class="med-bp-grid">
                <div class="med-bp-zone med-bp-high"><span>High (140+/90+)</span></div>
                <div class="med-bp-zone med-bp-stage1"><span>Stage 1 (130–139 / 80–89)</span></div>
                <div class="med-bp-zone med-bp-elevated"><span>Elevated (120–129 / &lt;80)</span></div>
                <div class="med-bp-zone med-bp-normal"><span>✓ Normal (&lt;120/80)</span></div>

                ${prevLeft !== null ? `
                    <span class="med-bp-prev-pin" style="left:${prevLeft.toFixed(1)}%; top:${prevTop.toFixed(1)}%;" title="Previous BP: ${prevBp.sys}/${prevBp.dia}"></span>
                ` : ""}

                ${curLeft !== null ? `
                    <span class="med-bp-cur-pin" style="left:${curLeft.toFixed(1)}%; top:${curTop.toFixed(1)}%;" title="Latest BP: ${sys}/${dia} (${bp.label})"></span>
                ` : ""}
            </div>

            <div class="flex items-center justify-between text-[9.5px] font-bold muted-text">
                <span>Diastolic 60 → 100 mmHg</span>
                <span>Systolic 90 → 160 mmHg</span>
            </div>
        </div>
    `;
}

export function renderMilestoneConstellationHtml({ profile = null, visits = [], customMilestones = [] } = {}) {
    const stage = getAgeStage(profile);
    const currentAgeMonths = calculateAgeMonths(profile?.dob);
    const isBabyToddler = stage === "infant" || stage === "toddler";

    const catalog = isBabyToddler
        ? MILESTONE_CATALOG.pediatric
        : stage === "child"
            ? MILESTONE_CATALOG.child
            : stage === "prenatal"
                ? MILESTONE_CATALOG.prenatal
                : stage === "senior"
                    ? MILESTONE_CATALOG.senior
                    : stage === "pet"
                        ? MILESTONE_CATALOG.pet
                        : MILESTONE_CATALOG.adult;

    const headingMap = {
        infant:   "Growth &amp; Developmental Milestones",
        toddler:  "Growth &amp; Developmental Milestones",
        child:    "Childhood Care &amp; Growth Track",
        prenatal: "Prenatal &amp; Maternal Care Track",
        senior:   "Senior Preventive &amp; Care Track",
        pet:      "Vet, Vaccine &amp; Wellness Track",
        adult:    "Preventive Care Milestones"
    };

    const achievedSet = new Set();
    const extraCustomSet = new Set();
    const textCorpus = (visits || [])
        .map((v) => `${v.title || ""} ${v.extraLab || ""} ${v.summary || ""}`)
        .join(" ")
        .toLowerCase();

    (visits || []).forEach((v) => {
        (v.milestones || []).forEach((m) => {
            const clean = String(m || "").trim();
            if (!clean) return;
            achievedSet.add(clean.toLowerCase());
            const inCatalog = catalog.some((c) => c.id === clean || c.label.toLowerCase() === clean.toLowerCase());
            if (!inCatalog) extraCustomSet.add(clean);
        });
    });

    (customMilestones || []).forEach((m) => {
        const clean = String(m || "").trim();
        if (clean) {
            achievedSet.add(clean.toLowerCase());
            extraCustomSet.add(clean);
        }
    });

    const items = catalog.map((m) => {
        const byIdOrLabel = achievedSet.has(m.id.toLowerCase()) || achievedSet.has(m.label.toLowerCase());
        const byKeyword = (m.keywords || []).some((kw) => textCorpus.includes(kw));
        const byBp = m.id === "bp_healthy" && (visits || []).some((v) => v.vitals?.sys && v.vitals.sys < 120 && v.vitals?.dia && v.vitals.dia < 80);
        const achieved = byIdOrLabel || byKeyword || byBp;
        const isUpNext = !achieved && isBabyToddler && currentAgeMonths !== null && Math.abs(m.targetMonth - currentAgeMonths) <= 3;
        return { ...m, achieved, isUpNext };
    });

    const doneCount = items.filter((i) => i.achieved).length + extraCustomSet.size;
    const pct = Math.round((items.filter((i) => i.achieved).length / Math.max(1, items.length)) * 100);

    return `
        <div class="med-milestone-stage space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="text-base">🌟</span>
                    <div>
                        <h3 class="font-display font-bold text-sm">${headingMap[stage] || "Preventive Care Milestones"}</h3>
                        <p class="text-[11px] muted-text">Auto-lights up from your Post-Appointment Wrap-Ups &amp; visit notes.</p>
                    </div>
                </div>
                <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    ★ ${doneCount} Achieved • ${pct}%
                </span>
            </div>

            <div class="med-constellation-track custom-scroll">
                ${items.map((item, idx) => `
                    <div class="med-milestone-node ${item.achieved ? "is-done" : ""} ${item.isUpNext ? "is-next" : ""}" style="--ms-i: ${idx};" title="${escapeHtml(item.label)} (${escapeHtml(item.ageLabel)})">
                        <div class="med-milestone-orb">
                            <span>${item.achieved ? "✓" : item.icon}</span>
                        </div>
                        <span class="med-milestone-age">${escapeHtml(item.ageLabel)}</span>
                        <span class="med-milestone-label">${escapeHtml(item.label)}</span>
                    </div>
                `).join("")}
            </div>

            ${extraCustomSet.size > 0 ? `
                <div class="flex flex-wrap gap-1.5 pt-1">
                    ${Array.from(extraCustomSet).map((cm) => `
                        <span class="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/35">
                            ⭐ ${escapeHtml(cm)}
                        </span>
                    `).join("")}
                </div>
            ` : ""}
        </div>
    `;
}

export function renderClinicalDashboardSectionHtml({
    profile = null,
    tasks = [],
    healthLogs = {},
    activeMetric = "auto",
    chartCanvasId = "health-clinical-chart"
} = {}) {
    const series = collectProfileClinicalSeries(profile, tasks, healthLogs);
    const stage = getAgeStage(profile);
    const ageMonths = calculateAgeMonths(profile?.dob);
    const isPediatric = stage === "infant" || stage === "toddler" || stage === "child";
    const showHeadTab = isPediatric && (ageMonths === null || ageMonths <= 36);

    const allowedMetrics = isPediatric
        ? (showHeadTab ? ["weight", "height", "head", "vitals"] : ["weight", "height", "vitals"])
        : stage === "pet"
            ? ["weight"]
            : ["vitals", "weight"];

    const chosenMetric = allowedMetrics.includes(activeMetric) ? activeMetric : allowedMetrics[0];

    const latestWrap = series.slice().reverse().find((v) => v.source === "wrapup") || null;
    const prevWrap = series.slice().reverse().find((v) => v.source === "wrapup" && v.id !== latestWrap?.id) || null;

    const latestBpVisit = series.slice().reverse().find((v) => v.vitals?.sys && v.vitals?.dia) || null;
    const prevBpVisit = series.slice().reverse().find((v) => v.vitals?.sys && v.vitals?.dia && v.id !== latestBpVisit?.id) || null;

    const latestMeas = latestWrap ? {
        weight: latestWrap.weightDisplay,
        height: latestWrap.heightDisplay,
        headOrSize: latestWrap.headDisplay,
        vitals: latestWrap.vitalsRaw || (latestBpVisit ? `BP ${latestBpVisit.vitals.sys}/${latestBpVisit.vitals.dia}${latestBpVisit.vitals.hr ? ` • HR ${latestBpVisit.vitals.hr} bpm` : ""}` : ""),
        extraLab: latestWrap.extraLab
    } : (latestBpVisit ? {
        vitals: `BP ${latestBpVisit.vitals.sys}/${latestBpVisit.vitals.dia}${latestBpVisit.vitals.hr ? ` • HR ${latestBpVisit.vitals.hr} bpm` : ""}`
    } : {});

    const prevMeasObj = prevWrap ? {
        date: prevWrap.date,
        measurements: {
            weight: prevWrap.weightDisplay,
            height: prevWrap.heightDisplay,
            headOrSize: prevWrap.headDisplay,
            vitals: prevWrap.vitalsRaw
        }
    } : null;

    let headlineBadge = isPediatric
        ? (ageMonths !== null && ageMonths <= 24 ? "WHO 0–24m Reference Curves" : "CDC 2–18y Reference Curves")
        : stage === "prenatal"
            ? "Prenatal Care & Maternal Vitals"
            : stage === "senior"
                ? "Senior Preventive & BP Ranges"
                : stage === "pet"
                    ? "Vet Weight & Wellness History"
                    : "AHA & Clinical Reference Ranges";

    if (isPediatric && chosenMetric !== "vitals" && ageMonths !== null) {
        const latestVal = chosenMetric === "weight"
            ? series.slice().reverse().find((v) => v.weightLbs)?.weightLbs
            : chosenMetric === "height"
                ? series.slice().reverse().find((v) => v.heightIn)?.heightIn
                : series.slice().reverse().find((v) => v.headIn)?.headIn;
        const latestPt = chosenMetric === "weight"
            ? series.slice().reverse().find((v) => v.weightLbs)
            : chosenMetric === "height"
                ? series.slice().reverse().find((v) => v.heightIn)
                : series.slice().reverse().find((v) => v.headIn);
        if (latestVal && latestPt?.ageMonths !== null && latestPt?.ageMonths !== undefined) {
            const p = estimateGrowthPercentile(latestVal, chosenMetric, latestPt.ageMonths, profile);
            if (p) headlineBadge = `${p.ordinal} Percentile • ${p.zoneLabel}`;
        }
    }

    const tabLabels = {
        weight: "⚖️ Weight",
        height: isPediatric && (ageMonths === null || ageMonths <= 24) ? "📏 Length" : "📏 Height",
        head:   "👶 Head Size",
        vitals: "🩺 Vitals & BP"
    };

    const gaugesHtml = renderCompactClinicalGaugesHtml({
        profile,
        visitDate: latestWrap?.date || latestBpVisit?.date || "",
        measurements: latestMeas,
        previousVisit: prevMeasObj
    });

    const showBpMatrix = stage !== "pet" && (!isPediatric || Boolean(latestBpVisit));

    return `
        <section class="surface-card rounded-3xl p-5 space-y-5 med-clinical-panel">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-10 h-10 rounded-2xl subtle-card flex items-center justify-center text-lg flex-shrink-0">🏥</span>
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="font-display font-extrabold text-lg">
                                ${isPediatric ? "Growth Percentile &amp; Milestones Chart" : stage === "pet" ? "Pet Weight &amp; Vet Milestones" : "Clinical Vitals &amp; Average Comparison"}
                            </h2>
                            <span class="med-status-badge med-badge-healthy">${escapeHtml(headlineBadge)}</span>
                        </div>
                        <p class="text-xs muted-text mt-0.5">
                            ${profile?.dob
                                ? `Comparing ${escapeHtml(profile.name)} against ${isPediatric ? "WHO/CDC population percentiles (3rd – 97th)" : "AHA & clinical healthy reference ranges"} from saved Wrap-Ups.`
                                : "Set a birthday in People → Edit Profile to unlock exact age-matched WHO/CDC percentile curves."
                            }
                        </p>
                    </div>
                </div>

                ${allowedMetrics.length > 1 ? `
                    <div class="subtle-card p-1 rounded-full inline-flex flex-wrap items-center gap-1 text-[11px] font-bold">
                        ${allowedMetrics.map((mk) => `
                            <button type="button" data-clinical-metric="${mk}" class="px-3 py-1 rounded-full transition-all ${chosenMetric === mk ? "btn-primary" : ""}">
                                ${tabLabels[mk]}
                            </button>
                        `).join("")}
                    </div>
                ` : ""}
            </div>

            <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <div class="${showBpMatrix ? "xl:col-span-7" : "xl:col-span-12"} space-y-2.5">
                    <div class="med-chart-canvas-wrap">
                        <canvas id="${escapeHtml(chartCanvasId)}"></canvas>
                    </div>
                    ${isPediatric && chosenMetric !== "vitals" ? `
                        <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] font-semibold muted-text">
                            <div class="flex flex-wrap items-center gap-3">
                                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-emerald-400/50"></span> 15th–85th Typical Band</span>
                                <span class="inline-flex items-center gap-1"><span class="w-3 border-t-2 border-dashed border-sky-400"></span> 50th % Average</span>
                                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-pink-500"></span> ${escapeHtml(profile?.name || "Your")} Visits</span>
                            </div>
                            <span>${series.filter((v) => v.source === "wrapup").length} visit(s) logged</span>
                        </div>
                    ` : ""}
                </div>

                ${showBpMatrix ? `
                    <div class="xl:col-span-5 space-y-3">
                        ${renderBloodPressureMatrixHtml(
                            latestBpVisit?.vitals?.sys || null,
                            latestBpVisit?.vitals?.dia || null,
                            prevBpVisit?.vitals || null
                        )}
                    </div>
                ` : ""}
            </div>

            ${gaugesHtml}

            ${renderMilestoneConstellationHtml({ profile, visits: series })}

            <p class="text-[10.5px] muted-text text-center pt-1 border-t app-border">
                WHO / CDC &amp; AHA clinical reference ranges are shown for visual family tracking — always review growth curves and results with your doctor.
            </p>
        </section>
    `;
}

export function destroyClinicalChart(canvasEl) {
    if (canvasEl && canvasEl._nkClinicalChart) {
        canvasEl._nkClinicalChart.destroy();
        canvasEl._nkClinicalChart = null;
    }
}

export function mountClinicalChart(canvasEl, { profile = null, tasks = [], healthLogs = {}, metric = "auto" } = {}) {
    if (!canvasEl || typeof Chart === "undefined") return null;
    destroyClinicalChart(canvasEl);

    const series = collectProfileClinicalSeries(profile, tasks, healthLogs);
    const stage = getAgeStage(profile);
    const ageMonths = calculateAgeMonths(profile?.dob);
    const isPediatric = stage === "infant" || stage === "toddler" || stage === "child";
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const tickColor = isDark ? "#cbd5e1" : "#475569";
    const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";

    const chosenMetric = metric === "auto" ? (isPediatric ? "weight" : stage === "pet" ? "weight" : "vitals") : metric;
    const ctx = canvasEl.getContext("2d");

    if (isPediatric && chosenMetric !== "vitals") {
        const useWhoWindow = chosenMetric === "head" || ageMonths === null || ageMonths <= 24;
        const table = chosenMetric === "head"
            ? WHO_HEAD_IN
            : chosenMetric === "height"
                ? (useWhoWindow ? WHO_HEIGHT_IN : CDC_HEIGHT_IN)
                : (useWhoWindow ? WHO_WEIGHT_LBS : CDC_WEIGHT_LBS);

        const scale = getSexScale(profile, chosenMetric);
        const unitLabel = chosenMetric === "weight" ? "lbs" : "in";

        const userPoints = series
            .map((v) => {
                const y = chosenMetric === "weight" ? v.weightLbs : chosenMetric === "height" ? v.heightIn : v.headIn;
                if (!y || v.ageMonths === null || v.ageMonths === undefined) return null;
                const p = estimateGrowthPercentile(y, chosenMetric, v.ageMonths, profile);
                return { x: v.ageMonths, y, date: v.date, title: v.title, pct: p?.ordinal || "" };
            })
            .filter(Boolean);

        const minMonth = table[0][0];
        const maxMonth = table[table.length - 1][0];
        const toPts = (colIdx) => table.map((row) => ({
            x: row[0],
            y: Math.round(row[colIdx] * scale * 100) / 100
        }));

        const chart = new Chart(ctx, {
            type: "line",
            data: {
                datasets: [
                    { label: "3rd %", data: toPts(1), borderColor: "rgba(148, 163, 184, 0.45)", borderWidth: 1, borderDash: [4, 4], pointRadius: 0, tension: 0.38, fill: false },
                    { label: "15th %", data: toPts(2), borderColor: "rgba(56, 189, 248, 0.42)", borderWidth: 1.2, pointRadius: 0, tension: 0.38, backgroundColor: "rgba(56, 189, 248, 0.10)", fill: "-1" },
                    { label: "50th % (Avg)", data: toPts(3), borderColor: "#38bdf8", borderWidth: 2, borderDash: [6, 4], pointRadius: 0, tension: 0.38, backgroundColor: "rgba(16, 185, 129, 0.16)", fill: "-1" },
                    { label: "85th %", data: toPts(4), borderColor: "rgba(56, 189, 248, 0.42)", borderWidth: 1.2, pointRadius: 0, tension: 0.38, backgroundColor: "rgba(16, 185, 129, 0.16)", fill: "-1" },
                    { label: "97th %", data: toPts(5), borderColor: "rgba(148, 163, 184, 0.45)", borderWidth: 1, borderDash: [4, 4], pointRadius: 0, tension: 0.38, backgroundColor: "rgba(56, 189, 248, 0.10)", fill: "-1" },
                    {
                        label: `${profile?.name || "Your"} Growth`,
                        data: userPoints,
                        borderColor: "#ec4899",
                        backgroundColor: "#ec4899",
                        borderWidth: 3,
                        pointRadius: 6,
                        pointHoverRadius: 9,
                        pointBorderColor: "#ffffff",
                        pointBorderWidth: 2,
                        tension: 0.25,
                        fill: false
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 900, easing: "easeOutQuart" },
                interaction: { mode: "nearest", intersect: false },
                scales: {
                    x: {
                        type: "linear",
                        min: minMonth,
                        max: maxMonth,
                        title: { display: true, text: useWhoWindow ? "Age (Months)" : "Age (Years)", color: tickColor, font: { size: 11, weight: "bold" } },
                        ticks: { color: tickColor, callback: (val) => (useWhoWindow ? `${val}m` : `${Math.round(val / 12)}y`) },
                        grid: { color: gridColor }
                    },
                    y: {
                        title: { display: true, text: `${chosenMetric.charAt(0).toUpperCase() + chosenMetric.slice(1)} (${unitLabel})`, color: tickColor, font: { size: 11, weight: "bold" } },
                        ticks: { color: tickColor },
                        grid: { color: gridColor }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: (items) => {
                                const raw = items[0]?.raw;
                                if (raw?.date) return `${raw.title} • ${formatDateShort(raw.date)}`;
                                const m = items[0]?.parsed?.x;
                                return useWhoWindow ? `Age ${m} mos` : `Age ${(m / 12).toFixed(1)} yrs`;
                            },
                            label: (item) => {
                                const raw = item.raw;
                                if (raw?.pct) return `${item.dataset.label}: ${raw.y} ${unitLabel} (${raw.pct} percentile)`;
                                return `${item.dataset.label}: ${item.parsed.y} ${unitLabel}`;
                            }
                        }
                    }
                }
            }
        });

        canvasEl._nkClinicalChart = chart;
        return chart;
    }

    if (chosenMetric === "vitals") {
        const vitPoints = series.filter((v) => v.vitals?.sys || v.vitals?.hr);
        const labels = vitPoints.length > 0 ? vitPoints.map((v) => formatDateShort(v.date)) : ["Visit 1", "Visit 2", "Visit 3"];

        const chart = new Chart(ctx, {
            type: "line",
            data: {
                labels,
                datasets: [
                    { label: "Normal BP Ceiling (120)", data: labels.map(() => 120), borderColor: "rgba(16, 185, 129, 0.55)", borderDash: [5, 5], borderWidth: 1.5, pointRadius: 0, fill: false },
                    { label: "Systolic BP (mmHg)", data: vitPoints.map((v) => v.vitals.sys || null), borderColor: "#ec4899", backgroundColor: "rgba(236, 72, 153, 0.16)", borderWidth: 2.8, pointRadius: 5, pointBorderColor: "#ffffff", pointBorderWidth: 2, tension: 0.32, spanGaps: true },
                    { label: "Diastolic BP (mmHg)", data: vitPoints.map((v) => v.vitals.dia || null), borderColor: "#8b5cf6", backgroundColor: "rgba(139, 92, 246, 0.16)", borderWidth: 2.5, pointRadius: 5, pointBorderColor: "#ffffff", pointBorderWidth: 2, tension: 0.32, spanGaps: true },
                    { label: "Heart Rate (bpm)", data: vitPoints.map((v) => v.vitals.hr || null), borderColor: "#38bdf8", backgroundColor: "rgba(56, 189, 248, 0.16)", borderWidth: 2.5, pointRadius: 5, pointBorderColor: "#ffffff", pointBorderWidth: 2, tension: 0.32, spanGaps: true }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 850, easing: "easeOutQuart" },
                scales: {
                    x: { ticks: { color: tickColor }, grid: { display: false } },
                    y: { min: 45, max: 185, ticks: { color: tickColor }, grid: { color: gridColor } }
                },
                plugins: {
                    legend: { labels: { color: tickColor, usePointStyle: true, font: { size: 11 } } }
                }
            }
        });

        canvasEl._nkClinicalChart = chart;
        return chart;
    }

    const wPoints = series.filter((v) => v.weightLbs);
    const labels = wPoints.length > 0 ? wPoints.map((v) => formatDateShort(v.date)) : ["Log 1", "Log 2"];
    const latestH = series.slice().reverse().find((v) => v.heightIn)?.heightIn || null;
    const healthyLow = latestH && stage !== "prenatal" && stage !== "pet" ? Math.round((18.5 * latestH * latestH) / 703) : null;
    const healthyHigh = latestH && stage !== "prenatal" && stage !== "pet" ? Math.round((24.9 * latestH * latestH) / 703) : null;

    const datasets = [];
    if (healthyLow && healthyHigh) {
        datasets.push(
            { label: "Healthy BMI Low", data: labels.map(() => healthyLow), borderColor: "rgba(16, 185, 129, 0.4)", borderDash: [4, 4], borderWidth: 1.2, pointRadius: 0, fill: false },
            { label: "Healthy BMI Band", data: labels.map(() => healthyHigh), borderColor: "rgba(16, 185, 129, 0.4)", borderDash: [4, 4], borderWidth: 1.2, backgroundColor: "rgba(16, 185, 129, 0.14)", pointRadius: 0, fill: "-1" }
        );
    }

    datasets.push({
        label: "Weight (lbs)",
        data: wPoints.map((v) => v.weightLbs),
        borderColor: "#ec4899",
        backgroundColor: "rgba(236, 72, 153, 0.16)",
        borderWidth: 3,
        pointRadius: 5.5,
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
        tension: 0.32,
        fill: !healthyLow
    });

    const chart = new Chart(ctx, {
        type: "line",
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 850, easing: "easeOutQuart" },
            scales: {
                x: { ticks: { color: tickColor }, grid: { display: false } },
                y: { ticks: { color: tickColor }, grid: { color: gridColor } }
            },
            plugins: {
                legend: { labels: { color: tickColor, usePointStyle: true, font: { size: 11 } } }
            }
        }
    });

    canvasEl._nkClinicalChart = chart;
    return chart;
}
