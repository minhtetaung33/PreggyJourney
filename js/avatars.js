let svgUidCounter = 0;

function nextUid(prefix = "nk") {
    svgUidCounter += 1;
    return `${prefix}_${svgUidCounter}`;
}

function escapeAttr(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/'/g, "&#39;");
}

export const ANIMATED_AVATARS = [
    { id: "chibi-dad",       name: "Dad (Cozy)",        label: "Dad (Cozy)",        bg: "linear-gradient(135deg, #bae6fd 0%, #818cf8 100%)", ring: "#dbeafe" },
    { id: "chibi-mom",       name: "Mom (Sweet)",       label: "Mom (Sweet)",       bg: "linear-gradient(135deg, #fbcfe8 0%, #f9a8d4 100%)", ring: "#fce7f3" },
    { id: "chibi-girl",      name: "Girl (Ribbon)",     label: "Girl (Ribbon)",     bg: "linear-gradient(135deg, #f5d0fe 0%, #c084fc 100%)", ring: "#fae8ff" },
    { id: "chibi-boy",       name: "Boy (Sunny)",       label: "Boy (Sunny)",       bg: "linear-gradient(135deg, #a7f3d0 0%, #38bdf8 100%)", ring: "#d1fae5" },
    { id: "chibi-baby",      name: "Baby (Mochi)",      label: "Baby (Mochi)",      bg: "linear-gradient(135deg, #fef08a 0%, #fbcfe8 100%)", ring: "#fef9c3" },
    { id: "chibi-toddler",   name: "Toddler (Peach)",   label: "Toddler (Peach)",   bg: "linear-gradient(135deg, #fed7aa 0%, #fb7185 100%)", ring: "#ffedd5" },
    { id: "chibi-teen-girl", name: "Luna (Headphones)", label: "Luna (Headphones)", bg: "linear-gradient(135deg, #e9d5ff 0%, #f472b6 100%)", ring: "#f3e8ff" },
    { id: "chibi-teen-boy",  name: "Leo (Beanie)",      label: "Leo (Beanie)",      bg: "linear-gradient(135deg, #fde68a 0%, #fb923c 100%)", ring: "#fef3c7" },
    { id: "chibi-grandma",   name: "Grandma (Pearl)",   label: "Grandma (Pearl)",   bg: "linear-gradient(135deg, #ddd6fe 0%, #f9a8d4 100%)", ring: "#ede9fe" },
    { id: "chibi-grandpa",   name: "Grandpa (Warm)",    label: "Grandpa (Warm)",    bg: "linear-gradient(135deg, #bbf7d0 0%, #6ee7b7 100%)", ring: "#dcfce7" },
    { id: "chibi-blossom",   name: "Sakura (Blossom)",  label: "Sakura (Blossom)",  bg: "linear-gradient(135deg, #ffe4e6 0%, #f472b6 100%)", ring: "#ffe4e6" },
    { id: "chibi-star",      name: "Nova (Starry)",     label: "Nova (Starry)",     bg: "linear-gradient(135deg, #c7d2fe 0%, #8b5cf6 100%)", ring: "#e0e7ff" },
    { id: "chibi-chef",      name: "Chef (Boba)",       label: "Chef (Boba)",       bg: "linear-gradient(135deg, #fef3c7 0%, #fb923c 100%)", ring: "#fef9c3" },
    { id: "chibi-artist",    name: "Artist (Beret)",    label: "Artist (Beret)",    bg: "linear-gradient(135deg, #a5f3fc 0%, #a78bfa 100%)", ring: "#cffafe" },
    { id: "chibi-puppy",     name: "Puppy (Goldie)",    label: "Puppy (Goldie)",    bg: "linear-gradient(135deg, #fef08a 0%, #f59e0b 100%)", ring: "#fef3c7" },
    { id: "chibi-kitty",     name: "Kitty (Mimi)",      label: "Kitty (Mimi)",      bg: "linear-gradient(135deg, #fed7aa 0%, #f472b6 100%)", ring: "#ffedd5" }
];

export const CHIBI_AVATARS = ANIMATED_AVATARS;
export const AVATAR_CATALOG = ANIMATED_AVATARS;
export const DEFAULT_AVATAR_ID = "chibi-dad";

const LEGACY_AVATAR_MAP = {
    "mochi-bear":     "chibi-dad",
    "cloud-bunny":    "chibi-mom",
    "boba-cat":       "chibi-girl",
    "sunny-shiba":    "chibi-boy",
    "matcha-frog":    "chibi-toddler",
    "star-fox":       "chibi-teen-boy",
    "bamboo-panda":   "chibi-star",
    "pebble-penguin": "chibi-chef",
    "berry-koala":    "chibi-grandma",
    "dream-unicorn":  "chibi-teen-girl",
    "sprout-chick":   "chibi-baby",
    "cosmic-owl":     "chibi-grandpa",
    "peach-hamster":  "chibi-blossom",
    "coral-octo":     "chibi-artist",
    "honey-bee":      "chibi-kitty",
    "luma-sprite":    "chibi-star",
    "chibi-bunny":    "chibi-mom",
    "chibi-bear":     "chibi-dad",
    "chibi-cat":      "chibi-kitty",
    "chibi-shiba":    "chibi-puppy",
    "chibi-panda":    "chibi-star",
    "chibi-frog":     "chibi-toddler",
    "chibi-fox":      "chibi-teen-boy",
    "chibi-owl":      "chibi-grandma",
    "chibi-chick":    "chibi-baby",
    "chibi-cloud":    "chibi-star",
    "👨": "chibi-dad",
    "🐻": "chibi-dad",
    "🧸": "chibi-dad",
    "👤": "chibi-dad",
    "👩": "chibi-mom",
    "🐰": "chibi-mom",
    "🥰": "chibi-mom",
    "👧": "chibi-girl",
    "🎀": "chibi-girl",
    "👦": "chibi-boy",
    "🧑": "chibi-teen-boy",
    "👶": "chibi-baby",
    "🐣": "chibi-baby",
    "🍼": "chibi-baby",
    "👵": "chibi-grandma",
    "👴": "chibi-grandpa",
    "🌸": "chibi-blossom",
    "🦄": "chibi-teen-girl",
    "🤰": "chibi-mom",
    "🐶": "chibi-puppy",
    "🐾": "chibi-puppy",
    "🐱": "chibi-kitty",
    "🍓": "chibi-toddler",
    "🌟": "chibi-star",
    "☁️": "chibi-star"
};

const AVATAR_BY_ID = new Map(ANIMATED_AVATARS.map((a) => [a.id, a]));

export function resolveAvatarId(rawAvatar) {
    if (!rawAvatar) return "chibi-dad";
    if (AVATAR_BY_ID.has(rawAvatar)) return rawAvatar;
    if (LEGACY_AVATAR_MAP[rawAvatar]) return LEGACY_AVATAR_MAP[rawAvatar];
    return "chibi-dad";
}

export const normalizeAvatarId = resolveAvatarId;

export function getAvatarMeta(rawAvatar) {
    const id = resolveAvatarId(rawAvatar);
    return AVATAR_BY_ID.get(id) || ANIMATED_AVATARS[0];
}

function renderChibiFace({
    skin = "#ffe4d0",
    skinShadow = "#f7c7ab",
    eyeColor = "#3b2314",
    eyeGlow = "#a78bfa",
    mouth = "happy",
    glasses = null,
    mustache = false,
    pacifier = false,
    uid = 0
}) {
    const gSkin = `chSkin_${uid}`;

    const mouthMarkup = (() => {
        if (pacifier) {
            return `
                <ellipse cx="50" cy="65.5" rx="6.5" ry="4.8" fill="#f9a8d4" stroke="#f472b6" stroke-width="1.3"/>
                <circle cx="50" cy="65.5" r="2.6" fill="#fef08a"/>
                <path d="M46 68.5 Q50 72.5 54 68.5" fill="none" stroke="#f472b6" stroke-width="1.6" stroke-linecap="round"/>
            `;
        }
        if (mouth === "open") {
            return `
                <path d="M44.5 63.5 Q50 71.5 55.5 63.5 Z" fill="#fb7185" stroke="#431407" stroke-width="1.7" stroke-linejoin="round"/>
                <path d="M47 67 Q50 69.5 53 67" fill="#fda4af"/>
            `;
        }
        if (mouth === "cat") {
            return `<path d="M44.5 64 Q47.2 67.2 50 64.5 Q52.8 67.2 55.5 64" fill="none" stroke="#431407" stroke-width="2" stroke-linecap="round"/>`;
        }
        if (mouth === "soft") {
            return `<path d="M46 64.5 Q50 67.8 54 64.5" fill="none" stroke="#431407" stroke-width="2" stroke-linecap="round"/>`;
        }
        return `<path d="M44.5 63.5 Q50 69.2 55.5 63.5" fill="none" stroke="#431407" stroke-width="2.1" stroke-linecap="round"/>`;
    })();

    const glassesMarkup = glasses ? `
        <g stroke="${glasses}" stroke-width="2.1" fill="rgba(255,255,255,0.20)">
            <circle cx="38" cy="54.5" r="8.2"/>
            <circle cx="62" cy="54.5" r="8.2"/>
            <line x1="46.2" y1="54.5" x2="53.8" y2="54.5"/>
        </g>
    ` : "";

    const mustacheMarkup = mustache ? `
        <path d="M41.5 63.5 Q45.5 60.5 50 62.8 Q54.5 60.5 58.5 63.5 Q54.5 65.5 50 64.2 Q45.5 65.5 41.5 63.5 Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.9"/>
    ` : "";

    return `
        <defs>
            <radialGradient id="${gSkin}" cx="38%" cy="32%" r="70%">
                <stop offset="0%" stop-color="#fff5ec"/>
                <stop offset="55%" stop-color="${skin}"/>
                <stop offset="100%" stop-color="${skinShadow}"/>
            </radialGradient>
        </defs>
        <circle cx="22.5" cy="55" r="5.2" fill="${skinShadow}"/>
        <circle cx="23.2" cy="55" r="2.8" fill="#fca5a5" opacity="0.45"/>
        <circle cx="77.5" cy="55" r="5.2" fill="${skinShadow}"/>
        <circle cx="76.8" cy="55" r="2.8" fill="#fca5a5" opacity="0.45"/>

        <ellipse cx="50" cy="53" rx="28" ry="25.5" fill="url(#${gSkin})"/>

        <g class="av-eyes">
            <ellipse cx="38" cy="54.5" rx="5.4" ry="6.4" fill="${eyeColor}"/>
            <ellipse cx="38" cy="57.4" rx="3.4" ry="2" fill="${eyeGlow}" opacity="0.65"/>
            <circle cx="39.8" cy="52" r="2.1" fill="#ffffff"/>
            <circle cx="36.2" cy="56.5" r="1.1" fill="#ffffff"/>
            <path d="M32 50 Q38 47 44 50" fill="none" stroke="#1e1b4b" stroke-width="1.6" stroke-linecap="round"/>

            <ellipse cx="62" cy="54.5" rx="5.4" ry="6.4" fill="${eyeColor}"/>
            <ellipse cx="62" cy="57.4" rx="3.4" ry="2" fill="${eyeGlow}" opacity="0.65"/>
            <circle cx="63.8" cy="52" r="2.1" fill="#ffffff"/>
            <circle cx="60.2" cy="56.5" r="1.1" fill="#ffffff"/>
            <path d="M56 50 Q62 47 68 50" fill="none" stroke="#1e1b4b" stroke-width="1.6" stroke-linecap="round"/>
        </g>

        <ellipse cx="29.5" cy="61.5" rx="5.8" ry="3.2" fill="#fb7185" opacity="0.52"/>
        <circle cx="28" cy="60.8" r="1" fill="#ffffff" opacity="0.7"/>
        <ellipse cx="70.5" cy="61.5" rx="5.8" ry="3.2" fill="#fb7185" opacity="0.52"/>
        <circle cx="69" cy="60.8" r="1" fill="#ffffff" opacity="0.7"/>

        <circle cx="50" cy="58.5" r="1.1" fill="#d99b82"/>

        ${mustacheMarkup}
        ${mouthMarkup}
        ${glassesMarkup}
    `;
}

function renderChibiShirt(shirtColor, collarColor = "#ffffff", accent = "") {
    return `
        <path d="M23 98 C25 81 36 76 50 76 C64 76 75 81 77 98 Z" fill="${shirtColor}"/>
        <path d="M40 76 Q50 85 60 76" fill="none" stroke="${collarColor}" stroke-width="3.6" stroke-linecap="round"/>
        ${accent}
    `;
}

function renderSparkleCorner(color = "#fef08a", heart = false) {
    if (heart) {
        return `
            <g class="av-sparkle">
                <path d="M84 22 C84 18.5 89 18.5 89 22 C89 25.5 84 28.5 84 28.5 C84 28.5 79 25.5 79 22 C79 18.5 84 18.5 84 22 Z" fill="${color}"/>
            </g>
        `;
    }
    return `
        <g class="av-sparkle">
            <path d="M84 19 L86 13 L88 19 L94 21 L88 23 L86 29 L84 23 L78 21 Z" fill="${color}"/>
        </g>
    `;
}

function buildCharacterSvg(id, uid) {
    switch (id) {
        case "chibi-dad":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="40" rx="31" ry="26" fill="#3b2314"/>
                    ${renderChibiShirt("#3b82f6", "#e0f2fe")}
                    ${renderChibiFace({ skin: "#ffe2cc", skinShadow: "#f3c19e", eyeColor: "#2e1a12", eyeGlow: "#60a5fa", mouth: "open", uid })}
                    <path d="M20 48 C19 25 36 16 52 17 C69 18 81 28 80 48 C74 37 65 33 56 38 C53 31 44 31 39 39 C33 34 25 38 20 48 Z" fill="#4a2c1a"/>
                    <path d="M35 25 Q50 20 65 26" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="3" stroke-linecap="round"/>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-mom":
            return `
                <g class="av-bob">
                    <g class="av-ears"><circle cx="72" cy="24" r="11" fill="#6d3b27"/></g>
                    <path d="M18 52 C16 24 34 16 50 16 C66 16 84 24 82 52 L85 84 C74 88 26 88 15 84 Z" fill="#6d3b27"/>
                    ${renderChibiShirt("#fb7185", "#fff1f2")}
                    ${renderChibiFace({ skin: "#ffe7d6", skinShadow: "#f7c7b0", eyeColor: "#3b2314", eyeGlow: "#f472b6", mouth: "open", uid })}
                    <path d="M21 48 C22 25 36 18 50 18 C64 18 78 25 79 48 C71 38 62 32 52 35 C44 30 31 37 21 48 Z" fill="#7c442d"/>
                    <g class="av-acc">
                        <path d="M24 36 Q50 18 76 36" fill="none" stroke="#f472b6" stroke-width="4.8" stroke-linecap="round"/>
                        <circle cx="67" cy="27" r="4.2" fill="#fbcfe8"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fda4af", true)}
            `;
        case "chibi-girl":
            return `
                <g class="av-bob">
                    <g class="av-ears">
                        <ellipse cx="15" cy="54" rx="10" ry="18" fill="#31203d" transform="rotate(14 15 54)"/>
                        <ellipse cx="85" cy="54" rx="10" ry="18" fill="#31203d" transform="rotate(-14 85 54)"/>
                        <circle cx="22" cy="36" r="5" fill="#f472b6"/><circle cx="78" cy="36" r="5" fill="#f472b6"/>
                    </g>
                    <ellipse cx="50" cy="42" rx="30" ry="25" fill="#3b264a"/>
                    ${renderChibiShirt("#a855f7", "#fae8ff")}
                    ${renderChibiFace({ skin: "#ffeadc", skinShadow: "#f7cbb4", eyeColor: "#2e1065", eyeGlow: "#e879f9", mouth: "open", uid })}
                    <path d="M21 46 C22 24 35 17 50 17 C65 17 78 24 79 46 C71 42 64 41 58 43 L54 37 L49 43 C42 41 31 41 21 46 Z" fill="#462d59"/>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-boy":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="40" rx="30" ry="24" fill="#1e293b"/>
                    ${renderChibiShirt("#10b981", "#ecfdf5")}
                    ${renderChibiFace({ skin: "#ffe2cc", skinShadow: "#f2c19e", eyeColor: "#0f172a", eyeGlow: "#38bdf8", mouth: "open", uid })}
                    <path d="M20 48 C18 27 32 16 49 16 C67 16 82 26 80 48 L72 37 L64 43 L56 34 L46 42 L38 35 L29 42 Z" fill="#334155"/>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-baby":
            return `
                <g class="av-bob">
                    ${renderChibiShirt("#bae6fd", "#ffffff")}
                    ${renderChibiFace({ skin: "#ffefe4", skinShadow: "#fad4be", eyeColor: "#3b2314", eyeGlow: "#f9a8d4", pacifier: true, uid })}
                </g>
                ${renderSparkleCorner("#fda4af", true)}
            `;
        case "chibi-toddler":
            return `
                <g class="av-bob">
                    <path d="M20 56 C18 28 34 18 50 18 C66 18 82 28 80 56 L68 74 L32 74 Z" fill="#7c442d"/>
                    ${renderChibiShirt("#facc15", "#fffbeb")}
                    ${renderChibiFace({ skin: "#ffeadc", skinShadow: "#f7c9b0", eyeColor: "#431407", eyeGlow: "#fb923c", mouth: "open", uid })}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-teen-girl":
            return `
                <g class="av-bob">
                    <path d="M16 54 C15 24 32 15 50 15 C68 15 85 24 84 54 L87 88 L13 88 Z" fill="#c084fc"/>
                    ${renderChibiShirt("#6366f1", "#e0e7ff")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f5c8b6", eyeColor: "#4c1d95", eyeGlow: "#f472b6", mouth: "cat", uid })}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-teen-boy":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="43" rx="30" ry="23" fill="#292524"/>
                    ${renderChibiShirt("#f97316", "#ffedd5")}
                    ${renderChibiFace({ skin: "#ffe2cc", skinShadow: "#f0be9a", eyeColor: "#1c1917", eyeGlow: "#fbbf24", mouth: "happy", glasses: "#1e293b", uid })}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-grandma":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="43" rx="31" ry="25" fill="#e2e8f0"/>
                    ${renderChibiShirt("#a78bfa", "#ede9fe")}
                    ${renderChibiFace({ skin: "#ffeadc", skinShadow: "#f3c7b0", eyeColor: "#334155", eyeGlow: "#c084fc", mouth: "soft", glasses: "#f59e0b", uid })}
                </g>
                ${renderSparkleCorner("#fda4af", true)}
            `;
        case "chibi-grandpa":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="43" rx="30" ry="23" fill="#cbd5e1"/>
                    ${renderChibiShirt("#059669", "#d1fae5")}
                    ${renderChibiFace({ skin: "#ffe3cd", skinShadow: "#f1bf9c", eyeColor: "#1e293b", eyeGlow: "#34d399", mouth: "soft", glasses: "#64748b", mustache: true, uid })}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-blossom":
            return `
                <g class="av-bob">
                    <path d="M18 55 C17 24 33 16 50 16 C67 16 83 24 82 55 L68 79 L32 79 Z" fill="#f472b6"/>
                    ${renderChibiShirt("#ec4899", "#fce7f3")}
                    ${renderChibiFace({ skin: "#fff0e6", skinShadow: "#fbd0be", eyeColor: "#831843", eyeGlow: "#f9a8d4", mouth: "cat", uid })}
                </g>
                ${renderSparkleCorner("#fbcfe8", true)}
            `;
        case "chibi-star":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="43" rx="31" ry="26" fill="#312e81"/>
                    ${renderChibiShirt("#7c3aed", "#ede9fe")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f4c9b4", eyeColor: "#1e1b4b", eyeGlow: "#fde047", mouth: "happy", uid })}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-chef":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="44" rx="29" ry="22" fill="#7c2d12"/>
                    ${renderChibiShirt("#ffffff", "#fb923c")}
                    ${renderChibiFace({ skin: "#ffe5d1", skinShadow: "#f5c2a0", eyeColor: "#431407", eyeGlow: "#fb923c", mouth: "open", uid })}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-artist":
            return `
                <g class="av-bob">
                    <path d="M18 54 C17 25 33 17 50 17 C67 17 83 25 82 54 L84 82 L16 82 Z" fill="#f59e0b"/>
                    ${renderChibiShirt("#0ea5e9", "#e0f2fe")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f7cab4", eyeColor: "#1e3a8a", eyeGlow: "#38bdf8", mouth: "happy", uid })}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-puppy":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="53" rx="30" ry="27" fill="#f59e0b"/>
                    <ellipse cx="50" cy="62" rx="15" ry="11" fill="#fffbeb"/>
                    ${kwEyes(38, 62, 50, 3.5, 6)}
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;
        case "chibi-kitty":
        default:
            return `
                <g class="av-bob">
                    <polygon points="21,45 26,18 44,34" fill="#fb923c"/>
                    <polygon points="79,45 74,18 56,34" fill="#fb923c"/>
                    <ellipse cx="50" cy="55" rx="30" ry="26" fill="#ffedd5"/>
                    ${kwEyes(38, 62, 52, 3.5, 6)}
                </g>
                ${renderSparkleCorner("#fda4af", true)}
            `;
    }
}

export function renderAnimatedAvatar(avatarValue, {
    size = "md",
    photoUrl = "",
    name = "",
    className = "",
    interactive = true
} = {}) {
    const sizeClasses = {
        xs: "w-6 h-6",
        sm: "w-8 h-8",
        md: "w-11 h-11",
        lg: "w-14 h-14",
        xl: "w-[72px] h-[72px]"
    };
    const dim = sizeClasses[size] || sizeClasses.md;
    const meta = getAvatarMeta(avatarValue);
    const label = escapeAttr(name || meta.name);

    if (photoUrl) {
        return `
            <span class="cute-avatar ${interactive ? "cute-avatar-interactive" : ""} ${dim} ${className}" style="background:${meta.bg};" title="${label}">
                <img src="${escapeAttr(photoUrl)}" alt="${label}" class="w-full h-full object-cover rounded-full">
            </span>
        `;
    }

    const uid = ++svgUidCounter;
    return `
        <span class="cute-avatar ${interactive ? "cute-avatar-interactive" : ""} ${dim} ${className}" style="background:${meta.bg};" title="${label}" role="img" aria-label="${label}">
            <svg viewBox="0 0 100 100" class="cute-avatar-svg w-full h-full overflow-visible" aria-hidden="true">
                ${buildCharacterSvg(meta.id, uid)}
            </svg>
        </span>
    `;
}

export function renderAvatarPicker(selectedAvatar = DEFAULT_AVATAR_ID, { inputName = "avatar" } = {}) {
    const activeId = resolveAvatarId(selectedAvatar);
    return `
        <div class="avatar-picker-wrap space-y-2">
            <input type="hidden" name="${escapeAttr(inputName)}" class="avatar-picker-input" value="${escapeAttr(activeId)}">
            <div class="grid grid-cols-4 sm:grid-cols-8 gap-2">
                ${ANIMATED_AVATARS.map((av) => `
                    <button
                        type="button"
                        data-avatar-pick="${escapeAttr(av.id)}"
                        class="avatar-choice-btn ${av.id === activeId ? "selected" : ""}"
                        title="${escapeAttr(av.name)}"
                    >
                        ${renderAnimatedAvatar(av.id, { size: "sm", interactive: false })}
                        <span class="text-[10px] font-bold truncate w-full text-center">${escapeAttr(av.name.split(" ")[0])}</span>
                    </button>
                `).join("")}
            </div>
        </div>
    `;
}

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
        case "school":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="${uid}_cap" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#6366f1"/>
                        </linearGradient>
                    </defs>
                    <path d="M22 50 L50 38 L78 50 L78 76 C78 82 64 88 50 88 C36 88 22 82 22 76 Z" fill="#fef3c7" stroke="#ffffff" stroke-width="3.2"/>
                    <polygon points="50,14 90,31 50,48 10,31" fill="url(#${uid}_cap)" stroke="#ffffff" stroke-width="3.2" stroke-linejoin="round"/>
                    <path d="M80 35 L82 60" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>
                    <circle cx="82" cy="63" r="5" fill="#fde047"/>
                    ${kwEyes(40, 60, 65, 3.1, 5)}
                </svg>
            `;
        case "work":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="${uid}_case" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#2dd4bf"/><stop offset="100%" stop-color="#0284c7"/>
                        </linearGradient>
                    </defs>
                    <path d="M36 28 L36 18 C36 14 64 14 64 18 L64 28" fill="none" stroke="#0f766e" stroke-width="7" stroke-linecap="round"/>
                    <rect x="16" y="28" width="68" height="54" rx="18" fill="url(#${uid}_case)" stroke="#ffffff" stroke-width="3.5"/>
                    <rect x="42" y="47" width="16" height="12" rx="4" fill="#fef08a" stroke="#ffffff" stroke-width="2"/>
                    ${kwEyes(36, 64, 42, 3, 5)}
                    <path class="kw-star" d="M84 15 L86 9 L88 15 L94 17 L88 19 L86 25 L84 19 L78 17 Z" fill="#fde047"/>
                </svg>
            `;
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
                    <ellipse cx="50" cy="56" rx="31" ry="27" fill="#fbbf24" stroke="#ffffff" stroke-width="3"/>
                    ${kwEyes(38, 62, 51, 3.5, 6)}
                </svg>
            `;
        case "baby-care":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <ellipse cx="50" cy="17" rx="8.5" ry="10.5" fill="#fde047" stroke="#ffffff" stroke-width="2.5"/>
                    <rect x="31" y="24" width="38" height="12" rx="6" fill="#f472b6" stroke="#ffffff" stroke-width="2.5"/>
                    <rect x="25" y="34" width="50" height="54" rx="18" fill="#ffffff" stroke="#fbcfe8" stroke-width="3.5"/>
                    ${kwEyes(40, 60, 61, 3.2, 5)}
                </svg>
            `;
        case "health":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 86 C50 86 14 63 14 39 C14 25 25 16 37 16 C44 16 48 20 50 25 C52 20 56 16 63 16 C75 16 86 25 86 39 C86 63 50 86 50 86 Z" fill="#ec4899" stroke="#ffffff" stroke-width="3.5"/>
                    ${kwEyes(38, 62, 47, 3.5, 6)}
                </svg>
            `;
        case "meals":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 88 C30 86 18 60 22 40 C25 28 36 24 50 26 C64 24 75 28 78 40 C82 60 70 86 50 88 Z" fill="#fb7185" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M32 28 Q50 12 68 28 Q58 34 50 26 Q42 34 32 28 Z" fill="#4ade80"/>
                    ${kwEyes(40, 60, 54, 3.3, 6)}
                </svg>
            `;
        case "school-work":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M36 26 C36 14 64 14 64 26" fill="none" stroke="#3b82f6" stroke-width="7" stroke-linecap="round"/>
                    <rect x="20" y="26" width="60" height="60" rx="22" fill="#60a5fa" stroke="#ffffff" stroke-width="3.5"/>
                    ${kwEyes(39, 61, 43, 3.2, 6)}
                </svg>
            `;
        case "money":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <ellipse cx="50" cy="56" rx="34" ry="27" fill="#fbcfe8" stroke="#ffffff" stroke-width="3.5"/>
                    <circle cx="36" cy="50" r="3.4" fill="#1e1b4b"/><circle cx="64" cy="50" r="3.4" fill="#1e1b4b"/>
                </svg>
            `;
        case "household":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M24 48 L76 48 L69 86 C68 90 32 90 31 86 Z" fill="#fb923c" stroke="#ffffff" stroke-width="3.2"/>
                    ${kwEyes(40, 60, 66, 3.1, 5)}
                </svg>
            `;
        case "notes":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <rect x="14" y="24" width="72" height="54" rx="16" fill="#fef3c7" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M18 29 L50 54 L82 29" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
                </svg>
            `;
        case "goals":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 10 L62 36 L90 40 L69 59 L74 87 L50 73 L26 87 L31 59 L10 40 L38 36 Z" fill="#fde047" stroke="#ffffff" stroke-width="3.5"/>
                    ${kwEyes(41, 59, 53, 3.1, 5)}
                </svg>
            `;
        case "more":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M24 54 L76 54 L70 86 L30 86 Z" fill="#f9a8d4" stroke="#ffffff" stroke-width="3"/>
                    ${kwEyes(40, 60, 68, 3, 5)}
                </svg>
            `;
        case "inbox":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <rect x="16" y="34" width="68" height="50" rx="16" fill="#a5b4fc" stroke="#ffffff" stroke-width="3.5"/>
                    ${kwEyes(38, 62, 68, 3, 5)}
                </svg>
            `;
        case "bell":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 16 C31 16 24 32 24 52 L17 70 L83 70 L76 52 C76 32 69 16 50 16 Z" fill="#fde047" stroke="#ffffff" stroke-width="3.5"/>
                    ${kwEyes(40, 60, 48, 3.2, 5)}
                </svg>
            `;
        case "env":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="50" cy="50" r="38" fill="#7dd3fc" stroke="#ffffff" stroke-width="3.5"/>
                    <circle cx="67" cy="31" r="9" fill="#fde047"/>
                </svg>
            `;
        case "customize":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <line x1="20" y1="80" x2="62" y2="38" stroke="#c084fc" stroke-width="10" stroke-linecap="round"/>
                    <path d="M68 12 L74 28 L90 32 L76 42 L80 58 L66 48 L52 56 L56 40 L44 30 L60 27 Z" fill="#fde047"/>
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
                    <circle cx="70" cy="68" r="8" fill="#fb7185" stroke="#ffffff" stroke-width="2.5"/>
                </svg>
            `;
        case "hydration":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 12 C50 12 20 48 20 66 C20 82 33 90 50 90 C67 90 80 82 80 66 C80 48 50 12 50 12 Z" fill="#38bdf8" stroke="#ffffff" stroke-width="3.5"/>
                    ${kwEyes(40, 60, 64, 3.2, 5)}
                </svg>
            `;
        case "edit":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M22 78 L30 56 L68 18 C73 13 81 13 86 18 C91 23 91 31 86 36 L48 74 Z" fill="#fde047" stroke="#ffffff" stroke-width="3.5"/>
                </svg>
            `;
        case "delete":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <rect x="24" y="32" width="52" height="54" rx="14" fill="#fda4af" stroke="#ffffff" stroke-width="3.5"/>
                    ${kwEyes(40, 60, 56, 3, 5)}
                </svg>
            `;
        case "clock":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <circle cx="50" cy="52" r="36" fill="#fef9c3" stroke="#f59e0b" stroke-width="5"/>
                    <line x1="50" y1="52" x2="50" y2="32" stroke="#1e1b4b" stroke-width="5.5" stroke-linecap="round"/>
                </svg>
            `;
        case "sparkles":
        default:
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M50 10 L58 40 L88 48 L58 56 L50 86 L42 56 L12 48 L42 40 Z" fill="#fde047" stroke="#ffffff" stroke-width="3"/>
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

export function hydrateKawaiiIcons(root = document) {
    if (!root) return;
    root.querySelectorAll("[data-kw-icon]").forEach((el) => {
        const iconId = el.dataset.kwIcon;
        const size = el.dataset.kwSize || "md";
        const animate = el.dataset.kwStatic !== "true";
        el.innerHTML = renderKawaiiIcon(iconId, { size, animate });
    });
}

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
                <g class="kw-del-body">
                    <rect x="28" y="34" width="84" height="74" rx="36" fill="url(#${uid}_body)" stroke="#334155" stroke-width="3"/>
                    <g class="kw-del-face-default">
                        <circle cx="53" cy="67" r="5.5" fill="#1e1b4b"/><circle cx="87" cy="67" r="5.5" fill="#1e1b4b"/>
                        <circle cx="70" cy="77" r="3.8" fill="none" stroke="#1e1b4b" stroke-width="2.8"/>
                    </g>
                    <g class="kw-del-face-happy">
                        <path d="M46 68 Q53 60 60 68 M80 68 Q87 60 94 68" fill="none" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
                        <path d="M62 74 Q70 84 78 74 Z" fill="#f43f5e"/>
                    </g>
                    <g class="kw-del-face-sad">
                        <path d="M47 64 L58 68 L47 72 M93 64 L82 68 L93 72" fill="none" stroke="#1e1b4b" stroke-width="3.2" stroke-linecap="round"/>
                        <path d="M63 79 Q70 73 77 79" fill="none" stroke="#1e1b4b" stroke-width="3" stroke-linecap="round"/>
                    </g>
                </g>
            </svg>
        </div>
    `;
}

export const KAWAII_PRODUCT_ICONS = [
    { id: "baby",         label: "Baby Milk",    bg: "#fef3c7", keywords: ["breast milk", "liquid gold", "pumped", "formula", "bottle"] },
    { id: "puree",        label: "Baby Puree",   bg: "#ffedd5", keywords: ["baby food", "puree", "pouch", "puffs", "gerber", "mash"] },
    { id: "babycare",     label: "Baby Care",    bg: "#fce7f3", keywords: ["diaper", "wipes", "pacifier", "stroller", "crib", "nursery", "baby"] },
    { id: "sweetpotato",  label: "Sweet Potato", bg: "#ffedd5", keywords: ["sweet potato", "yam", "taro", "ube"] },
    { id: "potato",       label: "Potato",       bg: "#fef3c7", keywords: ["potato", "potatoes", "spud", "fries"] },
    { id: "onion",        label: "Onion",        bg: "#f3e8ff", keywords: ["onion", "shallot", "scallion", "leek"] },
    { id: "garlic",       label: "Garlic",       bg: "#fef9c3", keywords: ["garlic", "ginger", "turmeric"] },
    { id: "carrot",       label: "Carrot",       bg: "#ffedd5", keywords: ["carrot", "radish", "turnip"] },
    { id: "corn",         label: "Corn",         bg: "#fef9c3", keywords: ["corn", "sweetcorn"] },
    { id: "mushroom",     label: "Mushroom",     bg: "#f5f0e6", keywords: ["mushroom", "shiitake"] },
    { id: "bellpepper",   label: "Bell Pepper",  bg: "#fee2e2", keywords: ["bell pepper", "sweet pepper"] },
    { id: "chili",        label: "Chili",        bg: "#ffe4e6", keywords: ["chili", "jalapeno", "jalapeño"] },
    { id: "cucumber",     label: "Cucumber",     bg: "#dcfce7", keywords: ["cucumber", "zucchini", "pickle", "squash"] },
    { id: "eggplant",     label: "Eggplant",     bg: "#f3e8ff", keywords: ["eggplant", "aubergine"] },
    { id: "pumpkin",      label: "Pumpkin",      bg: "#ffedd5", keywords: ["pumpkin", "butternut"] },
    { id: "tomato",       label: "Tomato",       bg: "#fee2e2", keywords: ["tomato", "salsa", "marinara"] },
    { id: "avocado",      label: "Avocado",      bg: "#dcfce7", keywords: ["avocado", "guac", "kiwi"] },
    { id: "lettuce",      label: "Lettuce",      bg: "#dcfce7", keywords: ["lettuce", "spinach", "kale", "cabbage", "salad", "greens"] },
    { id: "broccoli",     label: "Broccoli",     bg: "#d1fae5", keywords: ["broccoli", "cauliflower", "asparagus", "veggie", "vegetable", "produce"] },
    { id: "watermelon",   label: "Watermelon",   bg: "#ffe4e6", keywords: ["watermelon", "melon", "cantaloupe"] },
    { id: "pineapple",    label: "Pineapple",    bg: "#fef9c3", keywords: ["pineapple"] },
    { id: "strawberry",   label: "Berry",        bg: "#ffe4e6", keywords: ["strawberr", "blueberr", "raspberr", "berry", "berries", "cherry"] },
    { id: "grapes",       label: "Grapes",       bg: "#f3e8ff", keywords: ["grape", "grapes"] },
    { id: "orange",       label: "Orange",       bg: "#ffedd5", keywords: ["orange", "tangerine", "citrus"] },
    { id: "lemon",        label: "Lemon",        bg: "#fef9c3", keywords: ["lemon", "lime"] },
    { id: "peach",        label: "Peach",        bg: "#ffe4e6", keywords: ["peach", "plum"] },
    { id: "mango",        label: "Mango",        bg: "#fef3c7", keywords: ["mango", "papaya"] },
    { id: "pear",         label: "Pear",         bg: "#ecfccb", keywords: ["pear"] },
    { id: "apple",        label: "Apple",        bg: "#fee2e2", keywords: ["apple", "fruit"] },
    { id: "banana",       label: "Banana",       bg: "#fef9c3", keywords: ["banana"] },
    { id: "icecream",     label: "Ice Cream",    bg: "#fce7f3", keywords: ["ice cream", "gelato", "popsicle"] },
    { id: "peanutbutter", label: "Nut Butter",   bg: "#fef3c7", keywords: ["peanut butter", "almond butter", "tahini"] },
    { id: "milk",         label: "Milk",         bg: "#e0f2fe", keywords: ["milk", "cream", "dairy"] },
    { id: "butter",       label: "Butter",       bg: "#fef9c3", keywords: ["butter", "ghee"] },
    { id: "cheese",       label: "Cheese",       bg: "#fef3c7", keywords: ["cheese", "cheddar", "mozzarella"] },
    { id: "yogurt",       label: "Yogurt",       bg: "#fce7f3", keywords: ["yogurt", "kefir"] },
    { id: "eggs",         label: "Eggs",         bg: "#fef9c3", keywords: ["egg", "eggs", "omelet"] },
    { id: "shrimp",       label: "Shrimp",       bg: "#ffedd5", keywords: ["shrimp", "prawn", "crab", "lobster"] },
    { id: "fish",         label: "Seafood",      bg: "#e0f2fe", keywords: ["fish", "salmon", "tuna", "sushi", "seafood"] },
    { id: "bacon",        label: "Bacon",        bg: "#ffe4e6", keywords: ["bacon", "sausage", "ham"] },
    { id: "meat",         label: "Meat",         bg: "#ffe4e6", keywords: ["beef", "steak", "pork", "lamb", "burger", "meat"] },
    { id: "chicken",      label: "Poultry",      bg: "#ffedd5", keywords: ["chicken", "turkey", "poultry", "protein"] },
    { id: "tofu",         label: "Tofu",         bg: "#f5f5f4", keywords: ["tofu", "tempeh", "edamame"] },
    { id: "beans",        label: "Beans",        bg: "#ffedd5", keywords: ["bean", "beans", "lentil", "chickpea", "hummus"] },
    { id: "croissant",    label: "Pastry",       bg: "#fef3c7", keywords: ["croissant", "bagel", "muffin", "donut", "pancake", "waffle"] },
    { id: "bread",        label: "Bread",        bg: "#fef3c7", keywords: ["bread", "toast", "tortilla", "wrap", "sandwich", "bakery"] },
    { id: "cereal",       label: "Oats/Cereal",  bg: "#fef3c7", keywords: ["oat", "oatmeal", "cereal", "granola"] },
    { id: "flour",        label: "Baking",       bg: "#f5f5f4", keywords: ["flour", "sugar", "baking", "yeast"] },
    { id: "rice",         label: "Rice/Grain",   bg: "#f3f4f6", keywords: ["rice", "quinoa", "grain", "bowl"] },
    { id: "pasta",        label: "Noodles",      bg: "#fef9c3", keywords: ["pasta", "noodle", "ramen", "pho"] },
    { id: "oil",          label: "Oil",          bg: "#fef9c3", keywords: ["olive oil", "oil", "vinegar"] },
    { id: "honey",        label: "Honey/Jam",    bg: "#fef3c7", keywords: ["honey", "maple", "jam"] },
    { id: "spices",       label: "Spices",       bg: "#ffedd5", keywords: ["salt", "spice", "seasoning"] },
    { id: "sauce",        label: "Sauce",        bg: "#fee2e2", keywords: ["soy sauce", "ketchup", "sauce", "miso"] },
    { id: "soup",         label: "Soup/Can",     bg: "#ffedd5", keywords: ["soup", "broth", "curry", "can"] },
    { id: "frozen",       label: "Frozen",       bg: "#e0f2fe", keywords: ["frozen", "dumpling", "pizza"] },
    { id: "boba",         label: "Boba/Shake",   bg: "#fce7f3", keywords: ["boba", "smoothie", "milkshake"] },
    { id: "tea",          label: "Tea/Matcha",   bg: "#dcfce7", keywords: ["matcha", "tea"] },
    { id: "coffee",       label: "Coffee",       bg: "#f5f0e6", keywords: ["coffee", "latte", "espresso"] },
    { id: "water",        label: "Water",        bg: "#e0f2fe", keywords: ["water", "seltzer"] },
    { id: "juice",        label: "Juice",        bg: "#ffedd5", keywords: ["juice", "lemonade"] },
    { id: "soda",         label: "Soda",         bg: "#fee2e2", keywords: ["soda", "cola", "sparkling"] },
    { id: "drink",        label: "Drink",        bg: "#cffafe", keywords: ["drink", "beverage"] },
    { id: "chips",        label: "Chips",        bg: "#fef3c7", keywords: ["chip", "chips", "cracker", "pretzel"] },
    { id: "popcorn",      label: "Popcorn",      bg: "#fee2e2", keywords: ["popcorn"] },
    { id: "chocolate",    label: "Chocolate",    bg: "#f5e6d8", keywords: ["chocolate", "brownie", "candy"] },
    { id: "cake",         label: "Cake",         bg: "#fce7f3", keywords: ["cake", "cupcake", "pie", "dessert"] },
    { id: "nuts",         label: "Nuts/Seeds",   bg: "#fef3c7", keywords: ["nut", "nuts", "almond", "walnut", "seed", "chia"] },
    { id: "snack",        label: "Cookie/Snack", bg: "#fef3c7", keywords: ["cookie", "snack", "bar"] },
    { id: "laundry",      label: "Laundry",      bg: "#dbeafe", keywords: ["laundry", "detergent", "softener"] },
    { id: "paper",        label: "Paper Goods",  bg: "#f1f5f9", keywords: ["paper towel", "toilet paper", "tissue", "trash bag"] },
    { id: "cleaning",     label: "Cleaning",     bg: "#cffafe", keywords: ["soap", "dish soap", "shampoo", "clean", "household"] },
    { id: "pet",          label: "Pet",          bg: "#ffedd5", keywords: ["dog", "cat", "pet", "kibble", "litter"] },
    { id: "medicine",     label: "Vitamins",     bg: "#ede9fe", keywords: ["vitamin", "supplement", "medicine", "health"] },
    { id: "pantry",       label: "Pantry",       bg: "#ede9fe", keywords: ["pantry", "grocery", "other"] }
];

const CATEGORY_TO_DEFAULT_ICON = {
    "breast milk stash": "baby",
    "vegetables": "broccoli",
    "produce": "broccoli",
    "fruits": "strawberry",
    "dairy & eggs": "milk",
    "dairy": "milk",
    "meat & poultry": "meat",
    "protein": "chicken",
    "seafood & fish": "fish",
    "bakery & bread": "bread",
    "pantry & dry goods": "pantry",
    "pantry": "pantry",
    "beverages & drinks": "drink",
    "snacks & sweets": "snack",
    "household & cleaning": "cleaning",
    "household": "cleaning",
    "baby & kids": "babycare",
    "health & personal care": "medicine",
    "pet food & care": "pet"
};

export function guessProductIcon(name = "", category = "") {
    const text = String(name || "").toLowerCase();
    if (text) {
        for (const item of KAWAII_PRODUCT_ICONS) {
            if (item.keywords.some((kw) => text.includes(kw))) return item.id;
        }
    }
    const catKey = String(category || "").toLowerCase().trim();
    return CATEGORY_TO_DEFAULT_ICON[catKey] || "pantry";
}

function buildProductSvg(iconId) {
    switch (iconId) {
        case "apple":
            return `<circle cx="50" cy="56" r="30" fill="#fb7185" stroke="#ffffff" stroke-width="3"/><path d="M50 26 Q56 14 66 18" fill="none" stroke="#4ade80" stroke-width="6" stroke-linecap="round"/>${kwEyes(39, 61, 56, 3.2, 5)}`;
        case "banana":
            return `<path d="M24 74 C44 88 82 68 82 26 C72 24 66 32 64 46 C58 60 40 62 24 60 Z" fill="#fde047" stroke="#eab308" stroke-width="3.5"/>`;
        case "broccoli":
            return `<rect x="40" y="54" width="20" height="32" rx="8" fill="#86efac"/><circle cx="34" cy="40" r="18" fill="#22c55e"/><circle cx="66" cy="40" r="18" fill="#22c55e"/><circle cx="50" cy="30" r="20" fill="#4ade80"/>${kwEyes(40, 60, 40, 3, 5)}`;
        case "milk":
            return `<rect x="26" y="34" width="48" height="54" rx="10" fill="#ffffff" stroke="#38bdf8" stroke-width="3.5"/><path d="M26 36 L38 18 L62 18 L74 36 Z" fill="#bae6fd" stroke="#38bdf8" stroke-width="3"/>${kwEyes(40, 60, 62, 3, 5)}`;
        case "eggs":
            return `<ellipse cx="42" cy="58" rx="22" ry="28" fill="#fffbeb" stroke="#f59e0b" stroke-width="3"/><ellipse cx="62" cy="60" rx="20" ry="26" fill="#fef3c7" stroke="#f59e0b" stroke-width="3"/>`;
        case "bread":
            return `<rect x="20" y="26" width="60" height="58" rx="16" fill="#fde68a" stroke="#d97706" stroke-width="4"/>${kwEyes(40, 60, 56, 3, 5)}`;
        case "fish":
            return `<ellipse cx="47" cy="52" rx="32" ry="22" fill="#60a5fa" stroke="#ffffff" stroke-width="3"/><polygon points="74,52 92,34 92,70" fill="#38bdf8"/>`;
        case "chicken":
            return `<ellipse cx="46" cy="52" rx="28" ry="24" fill="#f59e0b" stroke="#ffffff" stroke-width="3"/>${kwEyes(36, 56, 50, 3, 5)}`;
        case "cleaning":
            return `<rect x="24" y="36" width="52" height="48" rx="18" fill="#67e8f9" stroke="#ffffff" stroke-width="3.5"/>${kwEyes(40, 60, 58, 3.1, 5)}`;
        case "baby":
        case "babycare":
            return `<rect x="28" y="30" width="44" height="56" rx="16" fill="#fce7f3" stroke="#f472b6" stroke-width="3.5"/>${kwEyes(40, 60, 58, 3, 5)}`;
        case "pet":
            return `<circle cx="30" cy="36" r="10" fill="#fb923c"/><circle cx="70" cy="36" r="10" fill="#fb923c"/><ellipse cx="50" cy="62" rx="26" ry="22" fill="#fdba74"/>${kwEyes(40, 60, 60, 3, 5)}`;
        case "pantry":
        default:
            return `<rect x="18" y="34" width="64" height="52" rx="16" fill="#ddd6fe" stroke="#ffffff" stroke-width="3.5"/>${kwEyes(39, 61, 58, 3.1, 5)}`;
    }
}

export function renderProductIcon(iconIdOrName, { category = "", size = "md", className = "" } = {}) {
    const isDirectId = KAWAII_PRODUCT_ICONS.some((p) => p.id === iconIdOrName);
    const resolvedId = isDirectId ? iconIdOrName : guessProductIcon(iconIdOrName, category);
    const meta = KAWAII_PRODUCT_ICONS.find((p) => p.id === resolvedId) || KAWAII_PRODUCT_ICONS[KAWAII_PRODUCT_ICONS.length - 1];
    const sizeMap = { xs: "w-6 h-6 p-0.5", sm: "w-8 h-8 p-1", md: "w-10 h-10 p-1.5", lg: "w-12 h-12 p-1.5" };
    const dim = sizeMap[size] || sizeMap.md;
    return `<span class="kw-product-badge ${dim} ${className}" style="background:${meta.bg};" title="${escapeAttr(meta.label)}" aria-hidden="true"><svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">${buildProductSvg(meta.id)}</svg></span>`;
}

export function renderProductIconPicker(selectedIconId = "pantry", { inputName = "productIcon" } = {}) {
    const activeId = KAWAII_PRODUCT_ICONS.some((p) => p.id === selectedIconId) ? selectedIconId : "pantry";
    return `
        <div class="product-icon-picker-wrap space-y-2">
            <input type="hidden" name="${escapeAttr(inputName)}" class="product-icon-input" value="${escapeAttr(activeId)}">
            <input type="search" class="product-icon-search app-input w-full px-3 py-1.5 rounded-full text-xs" placeholder="Search kawaii icons..." autocomplete="off">
            <div class="grid grid-cols-5 sm:grid-cols-6 gap-1.5 max-h-44 overflow-y-auto custom-scroll p-1">
                ${KAWAII_PRODUCT_ICONS.map((p) => `
                    <button type="button" data-product-icon-pick="${escapeAttr(p.id)}" data-icon-search="${escapeAttr(`${p.id} ${p.label}`.toLowerCase())}" class="product-icon-choice ${p.id === activeId ? "selected" : ""}" title="${escapeAttr(p.label)}">
                        ${renderProductIcon(p.id, { size: "sm" })}
                        <span class="text-[9px] font-bold truncate w-full text-center">${escapeAttr(p.label)}</span>
                    </button>
                `).join("")}
            </div>
        </div>
    `;
}

export function bindProductIconPicker(rootEl, { nameInputSelector = null, categorySelectSelector = null } = {}) {
    if (!rootEl) return;
    const hiddenInput = rootEl.querySelector(".product-icon-input");
    const searchInput = rootEl.querySelector(".product-icon-search");
    const buttons = rootEl.querySelectorAll("[data-product-icon-pick]");
    let userManuallyPicked = false;

    const selectIcon = (id) => {
        if (!hiddenInput) return;
        hiddenInput.value = id;
        buttons.forEach((btn) => btn.classList.toggle("selected", btn.dataset.productIconPick === id));
    };

    buttons.forEach((btn) => btn.addEventListener("click", () => {
        userManuallyPicked = true;
        selectIcon(btn.dataset.productIconPick);
    }));

    searchInput?.addEventListener("input", () => {
        const q = String(searchInput.value || "").trim().toLowerCase();
        buttons.forEach((btn) => btn.classList.toggle("hidden", Boolean(q) && !(btn.dataset.iconSearch || "").includes(q)));
    });

    const autoSuggest = () => {
        if (userManuallyPicked) return;
        const nameVal = nameInputSelector ? (rootEl.querySelector(nameInputSelector)?.value || "") : "";
        const catVal = categorySelectSelector ? (rootEl.querySelector(categorySelectSelector)?.value || "") : "";
        selectIcon(guessProductIcon(nameVal, catVal));
    };

    if (nameInputSelector) rootEl.querySelector(nameInputSelector)?.addEventListener("input", autoSuggest);
    if (categorySelectSelector) rootEl.querySelector(categorySelectSelector)?.addEventListener("change", autoSuggest);
}
