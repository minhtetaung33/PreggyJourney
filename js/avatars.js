// ============================================================================
// NestKnot — Unified Chibi Avatars & Kawaii Icon System
// 1. Live-Animated Chibi Household Avatars (12 Characters + Photo Fallback)
// 2. Site-Wide Kawaii Navigation & UI Icons (Orbs, Topbar, Hero & Actions)
// 3. Reactive Kawaii Delete Buddy SVG (for Yes/No Delete Confirmation Modal)
// 4. 30 Kawaii Product Icons + Smart Auto-Matcher & Interactive Icon Picker
// ============================================================================

let svgUidCounter = 0;

function nextUid(prefix = "nk") {
    svgUidCounter += 1;
    return `${prefix}_${svgUidCounter}`;
}

function esc(val) {
    return String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// ============================================================================
// 1. LIVE-ANIMATED CHIBI / KAWAII HOUSEHOLD AVATARS
// ============================================================================

export const CHIBI_AVATARS = [
    { id: "chibi-bunny",   label: "Mochi Bunny", bg: "linear-gradient(135deg, #fce7f3, #fbcfe8)", skin: "#fff5f7", accent: "#f472b6", ears: "bunny",  acc: "bow" },
    { id: "chibi-bear",    label: "Honey Bear",  bg: "linear-gradient(135deg, #fef3c7, #fde68a)", skin: "#d99b66", accent: "#f59e0b", ears: "bear",   acc: "star" },
    { id: "chibi-cat",     label: "Peach Cat",   bg: "linear-gradient(135deg, #ffedd5, #fed7aa)", skin: "#ffddc1", accent: "#fb923c", ears: "cat",    acc: "bell" },
    { id: "chibi-shiba",   label: "Shiba Pup",   bg: "linear-gradient(135deg, #fef9c3, #fcd34d)", skin: "#f4b96b", accent: "#ea580c", ears: "dog",    acc: "leaf" },
    { id: "chibi-panda",   label: "Boba Panda",  bg: "linear-gradient(135deg, #e0f2fe, #bae6fd)", skin: "#ffffff", accent: "#334155", ears: "panda",  acc: "heart" },
    { id: "chibi-frog",    label: "Mint Frog",   bg: "linear-gradient(135deg, #d1fae5, #a7f3d0)", skin: "#86efac", accent: "#10b981", ears: "frog",   acc: "crown" },
    { id: "chibi-fox",     label: "Star Fox",    bg: "linear-gradient(135deg, #fee2e2, #fecaca)", skin: "#fb923c", accent: "#ef4444", ears: "fox",    acc: "star" },
    { id: "chibi-owl",     label: "Lilac Owl",   bg: "linear-gradient(135deg, #ede9fe, #ddd6fe)", skin: "#c4b5fd", accent: "#7c3aed", ears: "owl",    acc: "glasses" },
    { id: "chibi-chick",   label: "Baby Chick",  bg: "linear-gradient(135deg, #fef9c3, #fde047)", skin: "#fde047", accent: "#f97316", ears: "chick",  acc: "sprout" },
    { id: "chibi-cloud",   label: "Sky Cloud",   bg: "linear-gradient(135deg, #e0f2fe, #c7d2fe)", skin: "#f8fafc", accent: "#38bdf8", ears: "cloud",  acc: "halo" },
    { id: "chibi-girl",    label: "Sunny Kid",   bg: "linear-gradient(135deg, #fce7f3, #ddd6fe)", skin: "#ffe4d6", accent: "#ec4899", ears: "hair-f", acc: "bow" },
    { id: "chibi-boy",     label: "Cozy Buddy",  bg: "linear-gradient(135deg, #dbeafe, #bae6fd)", skin: "#ffe4d6", accent: "#3b82f6", ears: "hair-m", acc: "cap" }
];

export const AVATAR_CATALOG = CHIBI_AVATARS;
export const DEFAULT_AVATAR_ID = "chibi-bunny";

const LEGACY_EMOJI_TO_AVATAR = {
    "🐰": "chibi-bunny", "👩": "chibi-girl", "👧": "chibi-girl", "🤱": "chibi-bunny", "🤰": "chibi-bunny",
    "🐻": "chibi-bear",  "👨": "chibi-boy",  "👦": "chibi-boy",  "🧑": "chibi-boy",
    "🐱": "chibi-cat",   "🐶": "chibi-shiba","🐼": "chibi-panda","🐸": "chibi-frog",
    "🦊": "chibi-fox",   "🦉": "chibi-owl",  "👶": "chibi-chick","🐣": "chibi-chick",
    "🐥": "chibi-chick", "☁️": "chibi-cloud","👵": "chibi-owl",  "👴": "chibi-bear"
};

export function normalizeAvatarId(rawAvatar, fallbackName = "") {
    if (rawAvatar && CHIBI_AVATARS.some((a) => a.id === rawAvatar)) return rawAvatar;
    if (rawAvatar && LEGACY_EMOJI_TO_AVATAR[rawAvatar]) return LEGACY_EMOJI_TO_AVATAR[rawAvatar];
    if (fallbackName) {
        let hash = 0;
        for (let i = 0; i < fallbackName.length; i++) hash = (hash * 31 + fallbackName.charCodeAt(i)) >>> 0;
        return CHIBI_AVATARS[hash % CHIBI_AVATARS.length].id;
    }
    return DEFAULT_AVATAR_ID;
}

export function getAvatarMeta(rawAvatar, fallbackName = "") {
    const id = normalizeAvatarId(rawAvatar, fallbackName);
    return CHIBI_AVATARS.find((a) => a.id === id) || CHIBI_AVATARS[0];
}

function renderAvatarEarsAndHair(meta) {
    switch (meta.ears) {
        case "bunny":
            return `
                <g class="av-ears">
                    <ellipse cx="35" cy="24" rx="8.5" ry="20" transform="rotate(-12 35 24)" fill="${meta.skin}" stroke="#334155" stroke-width="2.6"/>
                    <ellipse cx="35" cy="25" rx="4.2" ry="12" transform="rotate(-12 35 25)" fill="#fbcfe8"/>
                    <ellipse cx="65" cy="24" rx="8.5" ry="20" transform="rotate(12 65 24)" fill="${meta.skin}" stroke="#334155" stroke-width="2.6"/>
                    <ellipse cx="65" cy="25" rx="4.2" ry="12" transform="rotate(12 65 25)" fill="#fbcfe8"/>
                </g>
            `;
        case "bear":
            return `
                <g class="av-ears">
                    <circle cx="28" cy="31" r="12" fill="${meta.skin}" stroke="#451a03" stroke-width="2.6"/>
                    <circle cx="28" cy="31" r="6" fill="#fde68a"/>
                    <circle cx="72" cy="31" r="12" fill="${meta.skin}" stroke="#451a03" stroke-width="2.6"/>
                    <circle cx="72" cy="31" r="6" fill="#fde68a"/>
                </g>
            `;
        case "panda":
            return `
                <g class="av-ears">
                    <circle cx="28" cy="30" r="11.5" fill="#1e293b"/>
                    <circle cx="72" cy="30" r="11.5" fill="#1e293b"/>
                </g>
            `;
        case "cat":
        case "fox":
            return `
                <g class="av-ears">
                    <path d="M24 44 L22 18 L43 32 Z" fill="${meta.skin}" stroke="#334155" stroke-width="2.6" stroke-linejoin="round"/>
                    <path d="M27 38 L26 24 L37 32 Z" fill="#fda4af"/>
                    <path d="M76 44 L78 18 L57 32 Z" fill="${meta.skin}" stroke="#334155" stroke-width="2.6" stroke-linejoin="round"/>
                    <path d="M73 38 L74 24 L63 32 Z" fill="#fda4af"/>
                </g>
            `;
        case "dog":
            return `
                <g class="av-ears">
                    <ellipse cx="22" cy="48" rx="9" ry="16" transform="rotate(18 22 48)" fill="${meta.accent}" stroke="#451a03" stroke-width="2.4"/>
                    <ellipse cx="78" cy="48" rx="9" ry="16" transform="rotate(-18 78 48)" fill="${meta.accent}" stroke="#451a03" stroke-width="2.4"/>
                </g>
            `;
        case "frog":
            return `
                <g class="av-ears">
                    <circle cx="33" cy="31" r="11" fill="${meta.skin}" stroke="#065f46" stroke-width="2.4"/>
                    <circle cx="67" cy="31" r="11" fill="${meta.skin}" stroke="#065f46" stroke-width="2.4"/>
                </g>
            `;
        case "owl":
            return `
                <g class="av-ears">
                    <path d="M26 38 L24 22 L40 31 Z" fill="${meta.accent}"/>
                    <path d="M74 38 L76 22 L60 31 Z" fill="${meta.accent}"/>
                </g>
            `;
        case "chick":
            return `
                <g class="av-acc">
                    <path d="M46 27 Q50 14 55 24 Q60 16 61 28" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
                </g>
            `;
        case "cloud":
            return `
                <g class="av-ears">
                    <circle cx="30" cy="44" r="14" fill="#ffffff"/>
                    <circle cx="70" cy="44" r="14" fill="#ffffff"/>
                    <circle cx="50" cy="32" r="16" fill="#ffffff"/>
                </g>
            `;
        case "hair-f":
            return `
                <g class="av-ears">
                    <circle cx="22" cy="44" r="11" fill="#7c2d12"/>
                    <circle cx="78" cy="44" r="11" fill="#7c2d12"/>
                    <path d="M24 52 C24 24 76 24 76 52 C68 38 32 38 24 52 Z" fill="#7c2d12"/>
                </g>
            `;
        case "hair-m":
            return `
                <g class="av-ears">
                    <path d="M23 50 C24 23 76 23 77 50 C68 36 58 34 50 40 C42 33 32 37 23 50 Z" fill="#334155"/>
                </g>
            `;
        default:
            return "";
    }
}

function renderAvatarAccessory(meta) {
    switch (meta.acc) {
        case "bow":
            return `
                <g class="av-acc">
                    <path d="M62 29 L73 23 L71 35 Z" fill="#ec4899"/>
                    <path d="M62 29 L53 22 L53 34 Z" fill="#f472b6"/>
                    <circle cx="62" cy="29" r="3.4" fill="#fde047"/>
                </g>
            `;
        case "crown":
            return `
                <g class="av-acc">
                    <path d="M38 28 L42 16 L50 23 L58 16 L62 28 Z" fill="#fde047" stroke="#f59e0b" stroke-width="1.8" stroke-linejoin="round"/>
                </g>
            `;
        case "sprout":
            return `
                <g class="av-acc">
                    <path d="M50 26 Q50 14 58 12 Q57 22 50 24" fill="#4ade80" stroke="#15803d" stroke-width="1.5"/>
                    <path d="M50 26 Q48 16 41 14 Q43 22 50 24" fill="#86efac" stroke="#15803d" stroke-width="1.5"/>
                </g>
            `;
        case "glasses":
            return `
                <g stroke="#312e81" stroke-width="2.2" fill="rgba(255,255,255,0.28)">
                    <circle cx="38" cy="54" r="9"/>
                    <circle cx="62" cy="54" r="9"/>
                    <line x1="47" y1="54" x2="53" y2="54"/>
                </g>
            `;
        case "halo":
            return `<ellipse class="av-acc" cx="50" cy="18" rx="15" ry="4.5" fill="none" stroke="#fde047" stroke-width="3.2"/>`;
        case "heart":
            return `<path class="av-acc" d="M74 26 C74 26 67 21.5 67 17.8 C67 15.8 68.7 14.3 70.6 14.3 C72 14.3 73.2 15.1 74 16.3 C74.8 15.1 76 14.3 77.4 14.3 C79.3 14.3 81 15.8 81 17.8 C81 21.5 74 26 74 26 Z" fill="#fb7185"/>`;
        default:
            return `<path class="av-sparkle" d="M84 18 L86 12 L88 18 L94 20 L88 22 L86 28 L84 22 L78 20 Z" fill="#fef08a"/>`;
    }
}

export function renderAnimatedAvatar(avatarIdOrEmoji, {
    size = "md",
    photoUrl = "",
    name = "",
    interactive = true,
    className = ""
} = {}) {
    const sizeMap = {
        xs: "w-6 h-6",
        sm: "w-8 h-8",
        md: "w-11 h-11",
        lg: "w-14 h-14",
        xl: "w-20 h-20"
    };
    const dimClass = sizeMap[size] || sizeMap.md;
    const interactiveClass = interactive ? "cute-avatar-interactive" : "";

    if (photoUrl && /^https?:\/\//i.test(photoUrl)) {
        return `
            <span class="cute-avatar ${dimClass} ${interactiveClass} ${className}" title="${esc(name || "Profile")}">
                <img src="${esc(photoUrl)}" alt="${esc(name || "Profile")}" class="w-full h-full object-cover" loading="lazy">
            </span>
        `;
    }

    const meta = getAvatarMeta(avatarIdOrEmoji, name);
    const isPanda = meta.ears === "panda";
    const isChick = meta.ears === "chick";

    return `
        <span class="cute-avatar ${dimClass} ${interactiveClass} ${className}" style="background: ${meta.bg};" title="${esc(name || meta.label)}">
            <svg viewBox="0 0 100 100" class="cute-avatar-svg w-full h-full overflow-visible" aria-hidden="true">
                <g class="av-bob">
                    ${renderAvatarEarsAndHair(meta)}
                    <!-- Chubby Kawaii Head -->
                    <ellipse cx="50" cy="56" rx="28" ry="25" fill="${meta.skin}" stroke="#334155" stroke-width="2.6"/>
                    <ellipse cx="40" cy="40" rx="8" ry="3.6" fill="rgba(255,255,255,0.45)" transform="rotate(-18 40 40)"/>
                    ${isPanda ? `
                        <ellipse cx="38" cy="54" rx="7.5" ry="6.2" transform="rotate(-14 38 54)" fill="#1e293b"/>
                        <ellipse cx="62" cy="54" rx="7.5" ry="6.2" transform="rotate(14 62 54)" fill="#1e293b"/>
                    ` : ""}
                    <!-- Blinking Kawaii Eyes -->
                    <g class="av-eyes">
                        <circle cx="38.5" cy="54" r="4.2" fill="${isPanda ? "#ffffff" : "#1e1b4b"}"/>
                        <circle cx="61.5" cy="54" r="4.2" fill="${isPanda ? "#ffffff" : "#1e1b4b"}"/>
                        <circle cx="${isPanda ? "38.5" : "40"}" cy="${isPanda ? "54" : "52.3"}" r="${isPanda ? "2.1" : "1.5"}" fill="${isPanda ? "#1e1b4b" : "#ffffff"}"/>
                        <circle cx="${isPanda ? "61.5" : "63"}" cy="${isPanda ? "54" : "52.3"}" r="${isPanda ? "2.1" : "1.5"}" fill="${isPanda ? "#1e1b4b" : "#ffffff"}"/>
                    </g>
                    <!-- Rosy Cheeks -->
                    <ellipse cx="30" cy="61.5" rx="5.2" ry="3" fill="#fb7185" opacity="0.6"/>
                    <ellipse cx="70" cy="61.5" rx="5.2" ry="3" fill="#fb7185" opacity="0.6"/>
                    <!-- Cute Mouth / Beak -->
                    ${isChick
                        ? `<polygon points="45,59 55,59 50,66" fill="#f97316"/>`
                        : `<path d="M44.5 61.5 Q50 67.5 55.5 61.5" fill="none" stroke="#1e1b4b" stroke-width="2.5" stroke-linecap="round"/>`
                    }
                    ${renderAvatarAccessory(meta)}
                </g>
            </svg>
        </span>
    `;
}

export function renderAvatarPicker(selectedAvatar = DEFAULT_AVATAR_ID, { inputName = "avatar" } = {}) {
    const activeId = normalizeAvatarId(selectedAvatar);
    return `
        <div class="avatar-picker-wrap space-y-2">
            <input type="hidden" name="${esc(inputName)}" class="avatar-picker-input" value="${esc(activeId)}">
            <div class="grid grid-cols-4 sm:grid-cols-6 gap-2">
                ${CHIBI_AVATARS.map((av) => `
                    <button
                        type="button"
                        data-avatar-pick="${esc(av.id)}"
                        class="avatar-choice-btn ${av.id === activeId ? "selected" : ""}"
                        title="${esc(av.label)}"
                    >
                        ${renderAnimatedAvatar(av.id, { size: "sm", interactive: false })}
                        <span class="text-[10px] font-bold truncate w-full text-center">${esc(av.label.split(" ")[0])}</span>
                    </button>
                `).join("")}
            </div>
        </div>
    `;
}

// ============================================================================
// 2. SITE-WIDE KAWAII NAVIGATION & UI SVG ICONS
// ============================================================================

function kwEyes(x1, x2, y, r = 3.2, cheekOffset = 7) {
    return `
        <g class="kw-eyes">
            <circle cx="${x1}" cy="${y}" r="${r}" fill="#1e1b4b"/>
            <circle cx="${x2}" cy="${y}" r="${r}" fill="#1e1b4b"/>
            <circle cx="${x1 + 1.1}" cy="${y - 1.1}" r="${Math.max(1, r * 0.36)}" fill="#ffffff"/>
            <circle cx="${x2 + 1.1}" cy="${y - 1.1}" r="${Math.max(1, r * 0.36)}" fill="#ffffff"/>
        </g>
        <ellipse cx="${x1 - cheekOffset}" cy="${y + 4.5}" rx="4.2" ry="2.4" fill="#fb7185" opacity="0.62"/>
        <ellipse cx="${x2 + cheekOffset}" cy="${y + 4.5}" rx="4.2" ry="2.4" fill="#fb7185" opacity="0.62"/>
        <path d="M${(x1 + x2) / 2 - 4} ${y + 4.5} Q${(x1 + x2) / 2} ${y + 9} ${(x1 + x2) / 2 + 4} ${y + 4.5}" fill="none" stroke="#1e1b4b" stroke-width="2.4" stroke-linecap="round"/>
    `;
}

function buildKawaiiUiSvg(iconId) {
    const uid = nextUid("kui");

    switch (iconId) {
        case "home":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="${uid}_roof" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#f97316"/>
                        </linearGradient>
                    </defs>
                    <rect x="20" y="44" width="60" height="44" rx="14" fill="#fff7ed" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M11 49 L50 15 L89 49" fill="none" stroke="url(#${uid}_roof)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M44 74 C44 68 56 68 56 74 L56 88 L44 88 Z" fill="#fdba74"/>
                    ${kwEyes(38, 62, 58, 3.3, 6)}
                </svg>
            `;
        case "my-day":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <radialGradient id="${uid}_sun" cx="35%" cy="30%" r="70%">
                            <stop offset="0%" stop-color="#fef9c3"/><stop offset="60%" stop-color="#fde047"/><stop offset="100%" stop-color="#f59e0b"/>
                        </radialGradient>
                    </defs>
                    <g class="kw-sun-rays" stroke="#fde047" stroke-width="6" stroke-linecap="round">
                        <line x1="50" y1="8" x2="50" y2="18"/><line x1="50" y1="82" x2="50" y2="92"/>
                        <line x1="8" y1="50" x2="18" y2="50"/><line x1="82" y1="50" x2="92" y2="50"/>
                        <line x1="20" y1="20" x2="27" y2="27"/><line x1="73" y1="73" x2="80" y2="80"/>
                        <line x1="80" y1="20" x2="73" y2="27"/><line x1="27" y1="73" x2="20" y2="80"/>
                    </g>
                    <circle cx="50" cy="50" r="27" fill="url(#${uid}_sun)" stroke="#ffffff" stroke-width="3"/>
                    ${kwEyes(40, 60, 49, 3.4, 6)}
                </svg>
            `;
        case "calendar":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <rect x="13" y="20" width="74" height="68" rx="20" fill="#ffffff" stroke="#fbcfe8" stroke-width="3.5"/>
                    <path d="M13 39 C13 27 22 20 34 20 L66 20 C78 20 87 27 87 39 L87 43 L13 43 Z" fill="#f472b6"/>
                    <rect x="29" y="10" width="10" height="18" rx="5" fill="#fde047" stroke="#ffffff" stroke-width="2"/>
                    <rect x="61" y="10" width="10" height="18" rx="5" fill="#fde047" stroke="#ffffff" stroke-width="2"/>
                    ${kwEyes(38, 62, 62, 3.5, 7)}
                </svg>
            `;
        case "people":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="28" cy="30" r="13" fill="#f59e0b" stroke="#ffffff" stroke-width="2.5"/>
                    <circle cx="72" cy="30" r="13" fill="#f59e0b" stroke="#ffffff" stroke-width="2.5"/>
                    <circle cx="28" cy="30" r="6" fill="#fef3c7"/>
                    <circle cx="72" cy="30" r="6" fill="#fef3c7"/>
                    <ellipse cx="50" cy="56" rx="31" ry="27" fill="#fbbf24" stroke="#ffffff" stroke-width="3"/>
                    <ellipse cx="50" cy="64" rx="14" ry="10" fill="#fef3c7"/>
                    ${kwEyes(38, 62, 51, 3.5, 6)}
                </svg>
            `;
        case "health":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="${uid}_ht" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#fda4af"/><stop offset="100%" stop-color="#ec4899"/>
                        </linearGradient>
                    </defs>
                    <path d="M50 86 C50 86 14 63 14 39 C14 25 25 16 37 16 C44 16 48 20 50 25 C52 20 56 16 63 16 C75 16 86 25 86 39 C86 63 50 86 50 86 Z" fill="url(#${uid}_ht)" stroke="#ffffff" stroke-width="3.5"/>
                    <ellipse cx="32" cy="30" rx="8" ry="4" fill="rgba(255,255,255,0.5)" transform="rotate(-24 32 30)"/>
                    ${kwEyes(38, 62, 47, 3.5, 6)}
                </svg>
            `;
        case "meals":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 88 C30 86 18 60 22 40 C25 28 36 24 50 26 C64 24 75 28 78 40 C82 60 70 86 50 88 Z" fill="#fb7185" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M32 28 Q50 12 68 28 Q58 34 50 26 Q42 34 32 28 Z" fill="#4ade80" stroke="#15803d" stroke-width="2"/>
                    <circle cx="32" cy="44" r="2.2" fill="#fef08a"/><circle cx="68" cy="44" r="2.2" fill="#fef08a"/>
                    <circle cx="50" cy="76" r="2.2" fill="#fef08a"/>
                    ${kwEyes(40, 60, 54, 3.3, 6)}
                </svg>
            `;
        case "school-work":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M36 26 C36 14 64 14 64 26" fill="none" stroke="#3b82f6" stroke-width="7" stroke-linecap="round"/>
                    <rect x="20" y="26" width="60" height="60" rx="22" fill="#60a5fa" stroke="#ffffff" stroke-width="3.5"/>
                    <rect x="30" y="56" width="40" height="22" rx="10" fill="#dbeafe"/>
                    ${kwEyes(39, 61, 43, 3.2, 6)}
                </svg>
            `;
        case "money":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="29" cy="30" r="10" fill="#f9a8d4" stroke="#ffffff" stroke-width="2.5"/>
                    <circle cx="71" cy="30" r="10" fill="#f9a8d4" stroke="#ffffff" stroke-width="2.5"/>
                    <ellipse cx="50" cy="56" rx="34" ry="27" fill="#fbcfe8" stroke="#ffffff" stroke-width="3.5"/>
                    <rect x="42" y="34" width="16" height="4.5" rx="2.2" fill="#db2777"/>
                    <ellipse cx="50" cy="63" rx="12" ry="8" fill="#f472b6"/>
                    <circle cx="46" cy="63" r="2" fill="#831843"/><circle cx="54" cy="63" r="2" fill="#831843"/>
                    <g class="kw-eyes">
                        <circle cx="36" cy="50" r="3.4" fill="#1e1b4b"/><circle cx="64" cy="50" r="3.4" fill="#1e1b4b"/>
                        <circle cx="37" cy="49" r="1.2" fill="#ffffff"/><circle cx="65" cy="49" r="1.2" fill="#ffffff"/>
                    </g>
                </svg>
            `;
        case "household":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 48 Q30 34 32 18 Q48 20 50 42" fill="#4ade80" stroke="#15803d" stroke-width="2.4"/>
                    <path d="M50 48 Q70 34 68 18 Q52 20 50 42" fill="#86efac" stroke="#15803d" stroke-width="2.4"/>
                    <path d="M24 48 L76 48 L69 86 C68 90 32 90 31 86 Z" fill="#fb923c" stroke="#ffffff" stroke-width="3.2"/>
                    <rect x="20" y="42" width="60" height="11" rx="5.5" fill="#fdba74" stroke="#ffffff" stroke-width="2.4"/>
                    ${kwEyes(40, 60, 66, 3.1, 5)}
                </svg>
            `;
        case "notes":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <rect x="14" y="24" width="72" height="54" rx="16" fill="#fef3c7" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M18 29 L50 54 L82 29" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M50 66 C50 66 40 59 40 53.5 C40 50.5 42.5 48.5 45.2 48.5 C47.2 48.5 48.9 49.7 50 51.3 C51.1 49.7 52.8 48.5 54.8 48.5 C57.5 48.5 60 50.5 60 53.5 C60 59 50 66 50 66 Z" fill="#f472b6"/>
                </svg>
            `;
        case "goals":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 10 L62 36 L90 40 L69 59 L74 87 L50 73 L26 87 L31 59 L10 40 L38 36 Z" fill="#fde047" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                    ${kwEyes(41, 59, 53, 3.1, 5)}
                </svg>
            `;
        case "more":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M24 54 L76 54 L70 86 L30 86 Z" fill="#f9a8d4" stroke="#ffffff" stroke-width="3"/>
                    <path d="M20 55 C16 38 34 26 50 26 C66 26 84 38 80 55 Z" fill="#fff1f2" stroke="#fbcfe8" stroke-width="3"/>
                    <circle cx="50" cy="21" r="8" fill="#fb7185"/>
                    ${kwEyes(40, 60, 68, 3, 5)}
                </svg>
            `;
        case "inbox":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <rect x="16" y="34" width="68" height="50" rx="16" fill="#a5b4fc" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M18 46 L38 46 L43 56 L57 56 L62 46 L82 46" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
                    <path d="M50 14 L50 38 M40 28 L50 39 L60 28" fill="none" stroke="#f472b6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
                    ${kwEyes(38, 62, 68, 3, 5)}
                </svg>
            `;
        case "bell":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="50" cy="82" r="9" fill="#f59e0b"/>
                    <path d="M50 16 C31 16 24 32 24 52 L17 70 L83 70 L76 52 C76 32 69 16 50 16 Z" fill="#fde047" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                    ${kwEyes(40, 60, 48, 3.2, 5)}
                </svg>
            `;
        case "env":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="50" cy="50" r="38" fill="#7dd3fc" stroke="#ffffff" stroke-width="3.5"/>
                    <circle cx="67" cy="31" r="9" fill="#fde047"/>
                    <path d="M18 72 L42 40 L62 66 L74 52 L85 72 Z" fill="#34d399"/>
                    <path d="M35 49 L42 40 L49 49 Z" fill="#ffffff"/>
                </svg>
            `;
        case "customize":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <line x1="20" y1="80" x2="62" y2="38" stroke="#c084fc" stroke-width="10" stroke-linecap="round"/>
                    <path d="M68 12 L74 28 L90 32 L76 42 L80 58 L66 48 L52 56 L56 40 L44 30 L60 27 Z" fill="#fde047" stroke="#ffffff" stroke-width="2.5"/>
                </svg>
            `;
        case "family":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 50 L20 28 C14 38 14 62 20 72 Z" fill="#f472b6" stroke="#ffffff" stroke-width="3"/>
                    <path d="M50 50 L80 28 C86 38 86 62 80 72 Z" fill="#fb7185" stroke="#ffffff" stroke-width="3"/>
                    <circle cx="50" cy="50" r="13" fill="#fde047" stroke="#ffffff" stroke-width="3"/>
                </svg>
            `;
        case "appointment":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="50" cy="50" r="38" fill="#e0f2fe" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M32 28 L32 48 C32 62 68 62 68 48 L68 28" fill="none" stroke="#38bdf8" stroke-width="6" stroke-linecap="round"/>
                    <path d="M50 60 L50 74 C50 82 68 82 68 70" fill="none" stroke="#38bdf8" stroke-width="5.5" stroke-linecap="round"/>
                    <circle cx="70" cy="68" r="8" fill="#fb7185" stroke="#ffffff" stroke-width="2.5"/>
                </svg>
            `;
        case "hydration":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 12 C50 12 20 48 20 66 C20 82 33 90 50 90 C67 90 80 82 80 66 C80 48 50 12 50 12 Z" fill="#38bdf8" stroke="#ffffff" stroke-width="3.5"/>
                    <ellipse cx="36" cy="52" rx="5" ry="10" fill="rgba(255,255,255,0.45)" transform="rotate(18 36 52)"/>
                    ${kwEyes(40, 60, 64, 3.2, 5)}
                </svg>
            `;
        case "edit":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M22 78 L30 56 L68 18 C73 13 81 13 86 18 C91 23 91 31 86 36 L48 74 Z" fill="#fde047" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                    <path d="M62 24 L80 42" stroke="#f472b6" stroke-width="8"/>
                    <polygon points="22,78 30,56 48,74" fill="#ffe4d6"/>
                    <polygon points="22,78 26,67 35,76" fill="#334155"/>
                </svg>
            `;
        case "delete":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <rect x="24" y="32" width="52" height="54" rx="14" fill="#fda4af" stroke="#ffffff" stroke-width="3.5"/>
                    <rect x="18" y="22" width="64" height="12" rx="6" fill="#fb7185" stroke="#ffffff" stroke-width="3"/>
                    <path d="M40 22 L40 16 C40 12 60 12 60 16 L60 22" fill="none" stroke="#fb7185" stroke-width="5"/>
                    ${kwEyes(40, 60, 56, 3, 5)}
                </svg>
            `;
        case "clock":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="50" cy="52" r="36" fill="#fef9c3" stroke="#f59e0b" stroke-width="5"/>
                    <line x1="50" y1="52" x2="50" y2="32" stroke="#1e1b4b" stroke-width="5.5" stroke-linecap="round"/>
                    <line x1="50" y1="52" x2="66" y2="58" stroke="#ec4899" stroke-width="5" stroke-linecap="round"/>
                    <circle cx="50" cy="52" r="4.5" fill="#1e1b4b"/>
                </svg>
            `;
        case "sparkles":
        default:
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 10 L58 40 L88 48 L58 56 L50 86 L42 56 L12 48 L42 40 Z" fill="#fde047" stroke="#ffffff" stroke-width="3"/>
                    <path d="M78 14 L81 22 L89 25 L81 28 L78 36 L75 28 L67 25 L75 22 Z" fill="#f472b6"/>
                </svg>
            `;
    }
}

export function renderKawaiiIcon(iconId, { size = "md", className = "", animate = true } = {}) {
    const sizeMap = {
        xs: "w-4 h-4",
        sm: "w-5 h-5",
        md: "w-6 h-6",
        lg: "w-8 h-8",
        xl: "w-10 h-10"
    };
    const dim = sizeMap[size] || sizeMap.md;
    const animClass = animate ? "kw-ui-icon-live" : "";
    return `<span class="kw-ui-icon ${dim} ${animClass} ${className}" aria-hidden="true">${buildKawaiiUiSvg(iconId)}</span>`;
}

/**
 * Replaces any `<span data-kw-icon="home" data-kw-size="md">` elements inside a root node
 * with crisp Kawaii SVG icons.
 */
export function hydrateKawaiiIcons(root = document) {
    if (!root) return;
    root.querySelectorAll("[data-kw-icon]").forEach((el) => {
        const iconId = el.dataset.kwIcon;
        const size = el.dataset.kwSize || "md";
        const animate = el.dataset.kwStatic !== "true";
        el.innerHTML = renderKawaiiIcon(iconId, { size, animate });
    });
}

// ============================================================================
// 3. REACTIVE KAWAII DELETE BUDDY (YES/NO CONFIRMATION MODAL)
// ============================================================================

export function renderKawaiiDeleteBuddy() {
    const uid = nextUid("kdel");
    return `
        <div class="kw-delete-buddy mx-auto" aria-hidden="true">
            <svg viewBox="0 0 140 130" class="w-28 h-28 overflow-visible">
                <defs>
                    <radialGradient id="${uid}_body" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="58%" stop-color="#ffe4e6"/>
                        <stop offset="100%" stop-color="#fbcfe8"/>
                    </radialGradient>
                </defs>
                <!-- Soft Ground Shadow -->
                <ellipse cx="70" cy="116" rx="34" ry="7" fill="rgba(15, 23, 42, 0.16)"/>
                <!-- Floating Sparkles (brighten when hovering 'Keep It!') -->
                <g class="kw-del-sparkles">
                    <path d="M20 34 L23 26 L26 34 L34 37 L26 40 L23 48 L20 40 L12 37 Z" fill="#fde047"/>
                    <path d="M116 28 L119 20 L122 28 L130 31 L122 34 L119 42 L116 34 L108 31 Z" fill="#f472b6"/>
                    <path d="M110 78 C110 78 102 72.5 102 68.5 C102 66.2 103.8 64.5 106 64.5 C107.6 64.5 109 65.4 110 66.8 C111 65.4 112.4 64.5 114 64.5 C116.2 64.5 118 66.2 118 68.5 C118 72.5 110 78 110 78 Z" fill="#fb7185"/>
                </g>
                <!-- Animated Mochi Character -->
                <g class="kw-del-body">
                    <!-- Little Ears -->
                    <ellipse cx="44" cy="30" rx="10" ry="18" transform="rotate(-14 44 30)" fill="url(#${uid}_body)" stroke="#334155" stroke-width="3"/>
                    <ellipse cx="44" cy="31" rx="5" ry="10" transform="rotate(-14 44 31)" fill="#fda4af"/>
                    <ellipse cx="96" cy="30" rx="10" ry="18" transform="rotate(14 96 30)" fill="url(#${uid}_body)" stroke="#334155" stroke-width="3"/>
                    <ellipse cx="96" cy="31" rx="5" ry="10" transform="rotate(14 96 31)" fill="#fda4af"/>
                    <!-- Plump Body -->
                    <rect x="28" y="34" width="84" height="74" rx="36" fill="url(#${uid}_body)" stroke="#334155" stroke-width="3"/>
                    <ellipse cx="52" cy="48" rx="16" ry="6" fill="rgba(255,255,255,0.72)" transform="rotate(-14 52 48)"/>
                    <!-- Cute Little Paws -->
                    <ellipse cx="44" cy="96" rx="9" ry="6" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
                    <ellipse cx="96" cy="96" rx="9" ry="6" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
                    <!-- Rosy Cheeks -->
                    <ellipse cx="43" cy="76" rx="7" ry="4" fill="#fb7185" opacity="0.65"/>
                    <ellipse cx="97" cy="76" rx="7" ry="4" fill="#fb7185" opacity="0.65"/>

                    <!-- Default Curious / Nervous Face -->
                    <g class="kw-del-face-default">
                        <g class="kw-eyes">
                            <circle cx="53" cy="67" r="5.5" fill="#1e1b4b"/>
                            <circle cx="87" cy="67" r="5.5" fill="#1e1b4b"/>
                            <circle cx="55" cy="64.8" r="2" fill="#ffffff"/>
                            <circle cx="89" cy="64.8" r="2" fill="#ffffff"/>
                        </g>
                        <circle cx="70" cy="77" r="3.8" fill="none" stroke="#1e1b4b" stroke-width="2.8"/>
                        <!-- Cute Sweat Drop -->
                        <path class="kw-del-sweat" d="M104 48 C104 48 98 56 98 60 C98 63.3 100.7 66 104 66 C107.3 66 110 63.3 110 60 C110 56 104 48 104 48 Z" fill="#38bdf8" stroke="#ffffff" stroke-width="2"/>
                    </g>

                    <!-- Happy Relieved Face (Shown when hovering 'No, Keep It!') -->
                    <g class="kw-del-face-happy">
                        <path d="M46 68 Q53 60 60 68 M80 68 Q87 60 94 68" fill="none" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
                        <path d="M62 74 Q70 84 78 74 Z" fill="#f43f5e"/>
                    </g>

                    <!-- Dramatic Bye-Bye Face (Shown when hovering 'Yes, Delete') -->
                    <g class="kw-del-face-sad">
                        <path d="M47 64 L58 68 L47 72 M93 64 L82 68 L93 72" fill="none" stroke="#1e1b4b" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M63 79 Q70 73 77 79" fill="none" stroke="#1e1b4b" stroke-width="3" stroke-linecap="round"/>
                        <path d="M104 48 C104 48 98 56 98 60 C98 63.3 100.7 66 104 66 C107.3 66 110 63.3 110 60 C110 56 104 48 104 48 Z" fill="#38bdf8" stroke="#ffffff" stroke-width="2"/>
                    </g>
                </g>
            </svg>
        </div>
    `;
}

// ============================================================================
// 4. 30 KAWAII PRODUCT ICONS FOR GROCERIES & FOOD INVENTORY
// ============================================================================

export const KAWAII_PRODUCT_ICONS = [
    { id: "milk",       label: "Milk",        bg: "#e0f2fe", keywords: ["milk", "oat milk", "soy milk", "almond milk", "cream", "dairy"] },
    { id: "eggs",       label: "Eggs",        bg: "#fef9c3", keywords: ["egg", "eggs"] },
    { id: "cheese",     label: "Cheese",      bg: "#fef3c7", keywords: ["cheese", "cheddar", "mozzarella", "butter", "parmesan"] },
    { id: "yogurt",     label: "Yogurt",      bg: "#fce7f3", keywords: ["yogurt", "yoghurt", "kefir", "pudding"] },
    { id: "apple",      label: "Apple",       bg: "#fee2e2", keywords: ["apple", "pear", "peach", "fruit"] },
    { id: "strawberry", label: "Berry",       bg: "#ffe4e6", keywords: ["strawberr", "blueberr", "raspberr", "berry", "berries", "cherry"] },
    { id: "banana",     label: "Banana",      bg: "#fef9c3", keywords: ["banana", "lemon", "mango", "pineapple", "citrus", "orange"] },
    { id: "avocado",    label: "Avocado",     bg: "#dcfce7", keywords: ["avocado", "guac", "lime", "kiwi"] },
    { id: "broccoli",   label: "Greens",      bg: "#d1fae5", keywords: ["broccoli", "spinach", "lettuce", "kale", "veggie", "vegetable", "celery", "cucumber", "salad", "herb", "produce"] },
    { id: "carrot",     label: "Carrot",      bg: "#ffedd5", keywords: ["carrot", "sweet potato", "potato", "onion", "garlic", "ginger", "pumpkin"] },
    { id: "tomato",     label: "Tomato",      bg: "#fee2e2", keywords: ["tomato", "pepper", "chili", "salsa"] },
    { id: "meat",       label: "Meat",        bg: "#ffe4e6", keywords: ["beef", "steak", "pork", "bacon", "ham", "meat", "lamb", "sausage"] },
    { id: "chicken",    label: "Poultry",     bg: "#ffedd5", keywords: ["chicken", "turkey", "wing", "breast", "nugget", "protein"] },
    { id: "fish",       label: "Seafood",     bg: "#e0f2fe", keywords: ["fish", "salmon", "tuna", "shrimp", "prawn", "crab", "seafood", "sushi"] },
    { id: "bread",      label: "Bread",       bg: "#fef3c7", keywords: ["bread", "toast", "bagel", "croissant", "bun", "tortilla", "bakery", "muffin", "cake"] },
    { id: "rice",       label: "Rice/Grain",  bg: "#f3f4f6", keywords: ["rice", "oat", "quinoa", "cereal", "flour", "grain", "congee", "porridge"] },
    { id: "pasta",      label: "Noodles",     bg: "#fef9c3", keywords: ["pasta", "noodle", "spaghetti", "ramen", "macaroni", "udon"] },
    { id: "soup",       label: "Soup/Can",    bg: "#ffedd5", keywords: ["soup", "broth", "stew", "beans", "can", "canned", "tofu"] },
    { id: "drink",      label: "Drink",       bg: "#cffafe", keywords: ["water", "juice", "soda", "sparkling", "smoothie", "drink", "beverage"] },
    { id: "coffee",     label: "Coffee/Tea",  bg: "#f5f0e6", keywords: ["coffee", "tea", "matcha", "latte", "espresso", "cocoa"] },
    { id: "snack",      label: "Snack",       bg: "#fef3c7", keywords: ["snack", "chip", "cracker", "cookie", "chocolate", "candy", "nut", "almond", "popcorn", "bar"] },
    { id: "icecream",   label: "Treats",      bg: "#fce7f3", keywords: ["ice cream", "gelato", "popsicle", "dessert", "sorbet"] },
    { id: "frozen",     label: "Frozen",      bg: "#e0f2fe", keywords: ["frozen", "ice", "dumpling", "pizza"] },
    { id: "sauce",      label: "Sauce/Oil",   bg: "#fee2e2", keywords: ["oil", "olive", "sauce", "ketchup", "soy", "honey", "jam", "peanut butter", "salt", "spice", "vinegar", "dressing"] },
    { id: "baby",       label: "Baby Food",   bg: "#e0f2fe", keywords: ["formula", "baby food", "bottle", "puree", "puffs"] },
    { id: "babycare",   label: "Baby Care",   bg: "#fce7f3", keywords: ["diaper", "wipe", "pacifier", "stroller", "crib", "baby", "nursery"] },
    { id: "cleaning",   label: "Household",   bg: "#cffafe", keywords: ["soap", "detergent", "paper", "towel", "tissue", "sponge", "trash", "clean", "shampoo", "toothpaste", "household"] },
    { id: "pet",        label: "Pet",         bg: "#ffedd5", keywords: ["dog", "cat", "pet", "kibble", "litter", "treat"] },
    { id: "medicine",   label: "Vitamins",    bg: "#ede9fe", keywords: ["vitamin", "supplement", "medicine", "prenatal", "pill", "iron", "calcium", "health", "pharmacy"] },
    { id: "pantry",     label: "Pantry",      bg: "#ede9fe", keywords: ["pantry", "grocery", "other", "box", "bag"] }
];

const CATEGORY_TO_DEFAULT_ICON = {
    "produce": "broccoli",
    "fruit": "strawberry",
    "vege": "broccoli",
    "dairy & eggs": "milk",
    "dairy": "milk",
    "diary": "milk",
    "protein": "chicken",
    "meat": "meat",
    "seafood": "fish",
    "bakery": "bread",
    "grain": "rice",
    "pantry": "pantry",
    "frozen": "frozen",
    "beverages": "drink",
    "drinks": "drink",
    "snacks": "snack",
    "snack": "snack",
    "soup": "soup",
    "household": "cleaning",
    "baby & kids": "babycare",
    "baby": "baby",
    "health": "medicine",
    "pet": "pet",
    "dog": "pet"
};

export function guessProductIcon(name = "", category = "") {
    const text = String(name || "").toLowerCase();
    if (text) {
        for (const item of KAWAII_PRODUCT_ICONS) {
            if (item.keywords.some((kw) => text.includes(kw))) {
                return item.id;
            }
        }
    }
    const catKey = String(category || "").toLowerCase().trim();
    if (CATEGORY_TO_DEFAULT_ICON[catKey]) return CATEGORY_TO_DEFAULT_ICON[catKey];
    for (const [k, v] of Object.entries(CATEGORY_TO_DEFAULT_ICON)) {
        if (catKey.includes(k)) return v;
    }
    return "pantry";
}

function buildProductSvg(iconId) {
    switch (iconId) {
        case "milk":
            return `
                <rect x="26" y="34" width="48" height="54" rx="10" fill="#ffffff" stroke="#38bdf8" stroke-width="3.5"/>
                <path d="M26 36 L38 18 L62 18 L74 36 Z" fill="#bae6fd" stroke="#38bdf8" stroke-width="3" stroke-linejoin="round"/>
                <rect x="38" y="11" width="24" height="8" rx="4" fill="#38bdf8"/>
                <rect x="28" y="42" width="44" height="14" fill="#e0f2fe"/>
                ${kwEyes(40, 60, 62, 3.1, 5)}
            `;
        case "eggs":
            return `
                <ellipse cx="42" cy="58" rx="22" ry="28" fill="#fffbeb" stroke="#f59e0b" stroke-width="3"/>
                <ellipse cx="62" cy="60" rx="20" ry="26" fill="#fef3c7" stroke="#f59e0b" stroke-width="3"/>
                <circle cx="62" cy="62" r="10" fill="#facc15"/>
                ${kwEyes(35, 49, 56, 2.8, 4)}
            `;
        case "cheese":
            return `
                <path d="M16 46 L76 22 L84 78 L16 78 Z" fill="#fde047" stroke="#f59e0b" stroke-width="3.5" stroke-linejoin="round"/>
                <circle cx="66" cy="44" r="5" fill="#f59e0b" opacity="0.5"/>
                <circle cx="72" cy="66" r="4" fill="#f59e0b" opacity="0.5"/>
                ${kwEyes(36, 54, 60, 3, 5)}
            `;
        case "yogurt":
            return `
                <path d="M24 34 L76 34 L69 84 C68 88 32 88 31 84 Z" fill="#ffffff" stroke="#f472b6" stroke-width="3.5"/>
                <rect x="19" y="24" width="62" height="12" rx="6" fill="#f472b6"/>
                <circle cx="50" cy="20" r="7" fill="#fb7185"/>
                ${kwEyes(40, 60, 58, 3.1, 5)}
            `;
        case "apple":
            return `
                <path d="M50 28 Q50 14 58 14" fill="none" stroke="#92400e" stroke-width="4.5" stroke-linecap="round"/>
                <path d="M53 24 Q68 14 70 26 Q60 32 53 24 Z" fill="#4ade80"/>
                <path d="M50 32 C34 26 18 40 20 62 C22 82 38 90 50 86 C62 90 78 82 80 62 C82 40 66 26 50 32 Z" fill="#fb7185" stroke="#ffffff" stroke-width="3"/>
                ${kwEyes(39, 61, 56, 3.3, 5)}
            `;
        case "strawberry":
            return `
                <path d="M50 88 C30 86 18 60 22 40 C25 28 36 24 50 26 C64 24 75 28 78 40 C82 60 70 86 50 88 Z" fill="#fb7185" stroke="#ffffff" stroke-width="3"/>
                <path d="M32 28 Q50 12 68 28 Q58 34 50 26 Q42 34 32 28 Z" fill="#4ade80"/>
                <circle cx="32" cy="44" r="2.2" fill="#fef08a"/><circle cx="68" cy="44" r="2.2" fill="#fef08a"/>
                ${kwEyes(40, 60, 55, 3.2, 5)}
            `;
        case "banana":
            return `
                <path d="M24 74 C44 88 82 68 82 26 C74 22 68 24 68 30 C66 54 44 64 26 60 C20 59 18 69 24 74 Z" fill="#fde047" stroke="#eab308" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="70" y="16" width="9" height="10" rx="3" fill="#92400e"/>
                ${kwEyes(48, 63, 58, 2.8, 4)}
            `;
        case "avocado":
            return `
                <path d="M50 14 C34 14 22 40 22 62 C22 80 34 90 50 90 C66 90 78 80 78 62 C78 40 66 14 50 14 Z" fill="#4ade80" stroke="#15803d" stroke-width="3.5"/>
                <path d="M50 22 C39 22 30 43 30 61 C30 75 39 83 50 83 C61 83 70 75 70 61 C70 43 61 22 50 22 Z" fill="#d9f99d"/>
                <circle cx="50" cy="64" r="14" fill="#a16207"/>
                ${kwEyes(41, 59, 44, 2.8, 4)}
            `;
        case "broccoli":
            return `
                <rect x="40" y="54" width="20" height="32" rx="8" fill="#86efac" stroke="#16a34a" stroke-width="3"/>
                <circle cx="34" cy="40" r="18" fill="#22c55e"/><circle cx="66" cy="40" r="18" fill="#22c55e"/>
                <circle cx="50" cy="30" r="20" fill="#4ade80"/>
                ${kwEyes(40, 60, 40, 3.1, 5)}
            `;
        case "carrot":
            return `
                <path d="M50 28 Q38 10 34 16 Q42 26 48 28 M50 28 Q62 10 66 16 Q58 26 52 28 M50 28 L50 10" fill="none" stroke="#22c55e" stroke-width="5" stroke-linecap="round"/>
                <path d="M28 34 C28 26 72 26 72 34 L56 86 C53 92 47 92 44 86 Z" fill="#fb923c" stroke="#ffffff" stroke-width="3"/>
                ${kwEyes(41, 59, 49, 3, 5)}
            `;
        case "tomato":
            return `
                <ellipse cx="50" cy="56" rx="34" ry="29" fill="#ef4444" stroke="#ffffff" stroke-width="3"/>
                <path d="M36 30 L50 20 L64 30 L55 34 L50 28 L45 34 Z" fill="#22c55e"/>
                ${kwEyes(39, 61, 56, 3.3, 6)}
            `;
        case "meat":
            return `
                <path d="M20 58 C18 34 40 20 62 24 C82 28 88 52 78 72 C68 88 24 84 20 58 Z" fill="#f43f5e" stroke="#ffffff" stroke-width="4.5"/>
                <ellipse cx="38" cy="44" rx="9" ry="7" fill="#ffffff"/>
                ${kwEyes(46, 66, 56, 3, 5)}
            `;
        case "chicken":
            return `
                <rect x="62" y="54" width="22" height="11" rx="5" transform="rotate(28 62 54)" fill="#fffbeb" stroke="#d97706" stroke-width="2.5"/>
                <circle cx="80" cy="69" r="6" fill="#fffbeb"/><circle cx="75" cy="75" r="6" fill="#fffbeb"/>
                <ellipse cx="44" cy="50" rx="28" ry="24" transform="rotate(-14 44 50)" fill="#f59e0b" stroke="#ffffff" stroke-width="3"/>
                ${kwEyes(35, 53, 49, 3.1, 5)}
            `;
        case "fish":
            return `
                <polygon points="74,52 92,34 92,70" fill="#38bdf8" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round"/>
                <ellipse cx="47" cy="52" rx="32" ry="22" fill="#60a5fa" stroke="#ffffff" stroke-width="3"/>
                <circle cx="30" cy="49" r="3.8" fill="#1e1b4b"/><circle cx="31.2" cy="47.8" r="1.3" fill="#ffffff"/>
                <ellipse cx="34" cy="57" rx="4" ry="2.2" fill="#fb7185" opacity="0.6"/>
                <path d="M22 57 Q27 61 31 58" fill="none" stroke="#1e1b4b" stroke-width="2.2" stroke-linecap="round"/>
            `;
        case "bread":
            return `
                <path d="M20 42 C14 26 30 16 50 16 C70 16 86 26 80 42 L78 82 C78 86 22 86 22 82 Z" fill="#fde68a" stroke="#d97706" stroke-width="4.5" stroke-linejoin="round"/>
                ${kwEyes(39, 61, 54, 3.3, 6)}
            `;
        case "rice":
            return `
                <ellipse cx="50" cy="46" rx="30" ry="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
                <path d="M16 50 L84 50 C82 78 68 88 50 88 C32 88 18 78 16 50 Z" fill="#fb7185" stroke="#ffffff" stroke-width="3"/>
                ${kwEyes(39, 61, 66, 3.1, 5)}
            `;
        case "pasta":
            return `
                <ellipse cx="50" cy="50" rx="32" ry="18" fill="#fde047" stroke="#f59e0b" stroke-width="3"/>
                <path d="M26 48 Q42 36 56 48 T78 46" fill="none" stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round"/>
                <path d="M18 54 L82 54 C80 78 66 88 50 88 C34 88 20 78 18 54 Z" fill="#60a5fa" stroke="#ffffff" stroke-width="3"/>
                ${kwEyes(40, 60, 68, 3, 5)}
            `;
        case "soup":
            return `
                <path d="M36 24 Q33 16 38 12 M50 22 Q47 14 52 10 M64 24 Q61 16 66 12" fill="none" stroke="#94a3b8" stroke-width="3.2" stroke-linecap="round"/>
                <rect x="20" y="34" width="60" height="50" rx="16" fill="#fb923c" stroke="#ffffff" stroke-width="3.5"/>
                <rect x="24" y="44" width="52" height="28" rx="8" fill="#fff7ed"/>
                ${kwEyes(40, 60, 56, 3, 5)}
            `;
        case "drink":
            return `
                <line x1="56" y1="30" x2="68" y2="10" stroke="#f472b6" stroke-width="5.5" stroke-linecap="round"/>
                <path d="M28 30 L72 30 L66 86 L34 86 Z" fill="#67e8f9" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="24" y="26" width="52" height="9" rx="4.5" fill="#ffffff"/>
                ${kwEyes(41, 59, 57, 3.1, 5)}
            `;
        case "coffee":
            return `
                <path d="M72 44 C86 44 86 68 72 68" fill="none" stroke="#d97706" stroke-width="6"/>
                <rect x="20" y="34" width="54" height="50" rx="16" fill="#fed7aa" stroke="#ffffff" stroke-width="3.5"/>
                <ellipse cx="47" cy="36" rx="22" ry="6" fill="#92400e"/>
                ${kwEyes(37, 57, 58, 3.1, 5)}
            `;
        case "snack":
            return `
                <circle cx="50" cy="52" r="34" fill="#fbbf24" stroke="#d97706" stroke-width="3.5"/>
                <circle cx="32" cy="36" r="4" fill="#78350f"/><circle cx="68" cy="38" r="3.5" fill="#78350f"/>
                <circle cx="34" cy="70" r="3.5" fill="#78350f"/><circle cx="66" cy="68" r="4" fill="#78350f"/>
                ${kwEyes(40, 60, 52, 3.2, 5)}
            `;
        case "icecream":
            return `
                <polygon points="32,54 68,54 50,92" fill="#fcd34d" stroke="#d97706" stroke-width="3" stroke-linejoin="round"/>
                <circle cx="50" cy="38" r="24" fill="#fbcfe8" stroke="#ffffff" stroke-width="3"/>
                <circle cx="50" cy="14" r="6" fill="#fb7185"/>
                ${kwEyes(40, 60, 40, 3.1, 5)}
            `;
        case "frozen":
            return `
                <rect x="18" y="20" width="64" height="64" rx="18" fill="#bae6fd" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M50 28 L50 42 M43 35 L57 35" stroke="#0284c7" stroke-width="3.5" stroke-linecap="round"/>
                ${kwEyes(39, 61, 58, 3.2, 5)}
            `;
        case "sauce":
            return `
                <rect x="40" y="14" width="20" height="16" rx="5" fill="#fde047"/>
                <rect x="28" y="30" width="44" height="58" rx="14" fill="#fb7185" stroke="#ffffff" stroke-width="3.5"/>
                <rect x="34" y="44" width="32" height="30" rx="8" fill="#ffffff"/>
                ${kwEyes(42, 58, 57, 2.8, 4)}
            `;
        case "baby":
            return `
                <ellipse cx="50" cy="18" rx="7" ry="9" fill="#fde047"/>
                <rect x="34" y="24" width="32" height="10" rx="5" fill="#38bdf8"/>
                <rect x="30" y="34" width="40" height="54" rx="14" fill="#ffffff" stroke="#38bdf8" stroke-width="3.5"/>
                ${kwEyes(41, 59, 58, 3, 5)}
            `;
        case "babycare":
            return `
                <path d="M20 34 L80 34 L76 62 C72 80 58 86 50 86 C42 86 28 80 24 62 Z" fill="#fce7f3" stroke="#f472b6" stroke-width="3.5"/>
                <rect x="20" y="34" width="60" height="14" rx="5" fill="#f9a8d4"/>
                ${kwEyes(40, 60, 60, 3.1, 5)}
            `;
        case "cleaning":
            return `
                <circle cx="28" cy="24" r="9" fill="#bae6fd" stroke="#ffffff" stroke-width="2.5"/>
                <circle cx="72" cy="22" r="7" fill="#e0f2fe" stroke="#ffffff" stroke-width="2.5"/>
                <rect x="24" y="36" width="52" height="48" rx="18" fill="#67e8f9" stroke="#ffffff" stroke-width="3.5"/>
                ${kwEyes(40, 60, 58, 3.2, 5)}
            `;
        case "pet":
            return `
                <circle cx="28" cy="36" r="10" fill="#fb923c"/><circle cx="44" cy="24" r="10" fill="#fb923c"/>
                <circle cx="60" cy="24" r="10" fill="#fb923c"/><circle cx="74" cy="36" r="10" fill="#fb923c"/>
                <ellipse cx="50" cy="62" rx="26" ry="22" fill="#fdba74" stroke="#ffffff" stroke-width="3"/>
                ${kwEyes(40, 60, 60, 3.1, 5)}
            `;
        case "medicine":
            return `
                <rect x="26" y="18" width="48" height="14" rx="6" fill="#c084fc"/>
                <rect x="22" y="32" width="56" height="54" rx="16" fill="#ede9fe" stroke="#a855f7" stroke-width="3.5"/>
                <path d="M50 40 L50 52 M44 46 L56 46" stroke="#ec4899" stroke-width="4" stroke-linecap="round"/>
                ${kwEyes(40, 60, 66, 3, 5)}
            `;
        case "pantry":
        default:
            return `
                <path d="M32 38 C32 20 68 20 68 38" fill="none" stroke="#a855f7" stroke-width="6" stroke-linecap="round"/>
                <rect x="18" y="36" width="64" height="50" rx="16" fill="#ddd6fe" stroke="#ffffff" stroke-width="3.5"/>
                ${kwEyes(39, 61, 58, 3.2, 6)}
            `;
    }
}

export function renderProductIcon(iconIdOrName, { category = "", size = "md", className = "" } = {}) {
    const isDirectId = KAWAII_PRODUCT_ICONS.some((p) => p.id === iconIdOrName);
    const resolvedId = isDirectId ? iconIdOrName : guessProductIcon(iconIdOrName, category);
    const meta = KAWAII_PRODUCT_ICONS.find((p) => p.id === resolvedId) || KAWAII_PRODUCT_ICONS[KAWAII_PRODUCT_ICONS.length - 1];

    const sizeMap = {
        xs: "w-6 h-6 p-0.5",
        sm: "w-8 h-8 p-1",
        md: "w-10 h-10 p-1.5",
        lg: "w-12 h-12 p-1.5"
    };
    const dim = sizeMap[size] || sizeMap.md;

    return `
        <span
            class="kw-product-badge ${dim} ${className}"
            style="background: ${meta.bg};"
            title="${esc(meta.label)}"
            aria-hidden="true"
        >
            <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                ${buildProductSvg(meta.id)}
            </svg>
        </span>
    `;
}

export function renderProductIconPicker(selectedIconId = "pantry", { inputName = "productIcon" } = {}) {
    const activeId = KAWAII_PRODUCT_ICONS.some((p) => p.id === selectedIconId) ? selectedIconId : "pantry";
    return `
        <div class="product-icon-picker-wrap space-y-2">
            <input type="hidden" name="${esc(inputName)}" class="product-icon-input" value="${esc(activeId)}">
            <div class="grid grid-cols-5 sm:grid-cols-6 gap-1.5 max-h-40 overflow-y-auto custom-scroll p-1">
                ${KAWAII_PRODUCT_ICONS.map((p) => `
                    <button
                        type="button"
                        data-product-icon-pick="${esc(p.id)}"
                        class="product-icon-choice ${p.id === activeId ? "selected" : ""}"
                        title="${esc(p.label)}"
                    >
                        ${renderProductIcon(p.id, { size: "sm" })}
                        <span class="text-[9px] font-bold truncate w-full text-center">${esc(p.label)}</span>
                    </button>
                `).join("")}
            </div>
        </div>
    `;
}

export function bindProductIconPicker(rootEl, { nameInputSelector = null, categorySelectSelector = null } = {}) {
    if (!rootEl) return;
    const hiddenInput = rootEl.querySelector(".product-icon-input");
    const buttons = rootEl.querySelectorAll("[data-product-icon-pick]");
    let userManuallyPicked = false;

    const selectIcon = (id) => {
        if (!hiddenInput) return;
        hiddenInput.value = id;
        buttons.forEach((btn) => {
            btn.classList.toggle("selected", btn.dataset.productIconPick === id);
        });
    };

    buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
            userManuallyPicked = true;
            selectIcon(btn.dataset.productIconPick);
        });
    });

    const autoSuggest = () => {
        if (userManuallyPicked) return;
        const nameVal = nameInputSelector ? (rootEl.querySelector(nameInputSelector)?.value || "") : "";
        const catVal = categorySelectSelector ? (rootEl.querySelector(categorySelectSelector)?.value || "") : "";
        const guessed = guessProductIcon(nameVal, catVal);
        selectIcon(guessed);
    };

    if (nameInputSelector) {
        rootEl.querySelector(nameInputSelector)?.addEventListener("input", autoSuggest);
    }
    if (categorySelectSelector) {
        rootEl.querySelector(categorySelectSelector)?.addEventListener("change", autoSuggest);
    }
}