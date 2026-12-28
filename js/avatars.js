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
                    <g class="av-ears">
                        <circle cx="72" cy="24" r="11" fill="#6d3b27"/>
                    </g>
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
                        <circle cx="22" cy="36" r="5" fill="#f472b6"/>
                        <circle cx="78" cy="36" r="5" fill="#f472b6"/>
                    </g>
                    <ellipse cx="50" cy="42" rx="30" ry="25" fill="#3b264a"/>
                    ${renderChibiShirt("#a855f7", "#fae8ff")}
                    ${renderChibiFace({ skin: "#ffeadc", skinShadow: "#f7cbb4", eyeColor: "#2e1065", eyeGlow: "#e879f9", mouth: "open", uid })}
                    <path d="M21 46 C22 24 35 17 50 17 C65 17 78 24 79 46 C71 42 64 41 58 43 L54 37 L49 43 C42 41 31 41 21 46 Z" fill="#462d59"/>
                    <path d="M35 28 Q50 23 65 28" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2.6" stroke-linecap="round"/>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-boy":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="40" rx="30" ry="24" fill="#1e293b"/>
                    ${renderChibiShirt("#10b981", "#ecfdf5", `<line x1="45" y1="84" x2="45" y2="96" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/><line x1="55" y1="84" x2="55" y2="96" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>`)}
                    ${renderChibiFace({ skin: "#ffe2cc", skinShadow: "#f2c19e", eyeColor: "#0f172a", eyeGlow: "#38bdf8", mouth: "open", uid })}
                    <path d="M20 48 C18 27 32 16 49 16 C67 16 82 26 80 48 L72 37 L64 43 L56 34 L46 42 L38 35 L29 42 Z" fill="#334155"/>
                    <g class="av-acc">
                        <path d="M47 17 Q52 7 58 14" fill="none" stroke="#334155" stroke-width="4" stroke-linecap="round"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-baby":
            return `
                <g class="av-bob">
                    ${renderChibiShirt("#bae6fd", "#ffffff", `<path d="M37 78 Q50 94 63 78 Z" fill="#fffbeb" stroke="#fde68a" stroke-width="1.5"/>`)}
                    ${renderChibiFace({ skin: "#ffefe4", skinShadow: "#fad4be", eyeColor: "#3b2314", eyeGlow: "#f9a8d4", pacifier: true, uid })}
                    <g class="av-acc">
                        <path d="M48 28 C44 18 57 16 55 25 C54 29 48 29 50 24" fill="none" stroke="#7c442d" stroke-width="4.2" stroke-linecap="round"/>
                        <path d="M36 30 Q43 26 47 30" fill="none" stroke="#7c442d" stroke-width="2.6" stroke-linecap="round"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fda4af", true)}
            `;

        case "chibi-toddler":
            return `
                <g class="av-bob">
                    <path d="M20 56 C18 28 34 18 50 18 C66 18 82 28 80 56 C78 68 74 74 68 74 L32 74 C26 74 22 68 20 56 Z" fill="#7c442d"/>
                    ${renderChibiShirt("#facc15", "#fffbeb", `<circle cx="38" cy="86" r="2.5" fill="#ea580c"/><circle cx="62" cy="86" r="2.5" fill="#ea580c"/>`)}
                    ${renderChibiFace({ skin: "#ffeadc", skinShadow: "#f7c9b0", eyeColor: "#431407", eyeGlow: "#fb923c", mouth: "open", uid })}
                    <path d="M22 47 C24 25 36 18 50 18 C64 18 76 25 78 47 C68 38 60 36 50 40 C40 36 32 38 22 47 Z" fill="#8b4f36"/>
                    <g class="av-acc">
                        <circle cx="68" cy="34" r="5" fill="#fb7185"/>
                        <circle cx="68" cy="34" r="2" fill="#fef08a"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-teen-girl":
            return `
                <g class="av-bob">
                    <path d="M16 54 C15 24 32 15 50 15 C68 15 85 24 84 54 L87 88 L13 88 Z" fill="#c084fc"/>
                    ${renderChibiShirt("#6366f1", "#e0e7ff")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f5c8b6", eyeColor: "#4c1d95", eyeGlow: "#f472b6", mouth: "cat", uid })}
                    <path d="M20 48 C22 25 35 18 50 18 C65 18 78 25 80 48 C70 37 61 34 54 42 L48 34 C38 36 29 40 20 48 Z" fill="#d8b4fe"/>
                    <g class="av-ears">
                        <path d="M20 49 C20 20 80 20 80 49" fill="none" stroke="#f472b6" stroke-width="4.5" stroke-linecap="round"/>
                        <polygon points="27,26 33,12 42,22" fill="#f472b6"/>
                        <polygon points="73,26 67,12 58,22" fill="#f472b6"/>
                        <rect x="14" y="45" width="9" height="17" rx="4.5" fill="#ec4899" stroke="#ffffff" stroke-width="1.4"/>
                        <rect x="77" y="45" width="9" height="17" rx="4.5" fill="#ec4899" stroke="#ffffff" stroke-width="1.4"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-teen-boy":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="43" rx="30" ry="23" fill="#292524"/>
                    ${renderChibiShirt("#f97316", "#ffedd5")}
                    ${renderChibiFace({ skin: "#ffe2cc", skinShadow: "#f0be9a", eyeColor: "#1c1917", eyeGlow: "#fbbf24", mouth: "happy", glasses: "#1e293b", uid })}
                    <path d="M22 46 L29 37 L38 43 L48 36 L58 43 L68 37 L78 46 Z" fill="#44403c"/>
                    <g class="av-acc">
                        <path d="M21 39 C22 15 78 15 79 39 Z" fill="#ef4444"/>
                        <rect x="19" y="34" width="62" height="9" rx="4.5" fill="#dc2626"/>
                        <circle cx="50" cy="14" r="5" fill="#fca5a5"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-grandma":
            return `
                <g class="av-bob">
                    <g class="av-acc">
                        <circle cx="50" cy="15" r="11" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1.2"/>
                    </g>
                    <ellipse cx="50" cy="43" rx="31" ry="25" fill="#e2e8f0"/>
                    ${renderChibiShirt("#a78bfa", "#ede9fe", `<circle cx="44" cy="81" r="2.2" fill="#ffffff"/><circle cx="50" cy="83" r="2.2" fill="#ffffff"/><circle cx="56" cy="81" r="2.2" fill="#ffffff"/>`)}
                    ${renderChibiFace({ skin: "#ffeadc", skinShadow: "#f3c7b0", eyeColor: "#334155", eyeGlow: "#c084fc", mouth: "soft", glasses: "#f59e0b", uid })}
                    <path d="M21 47 C22 25 36 18 50 18 C64 18 78 25 79 47 C68 35 58 31 50 36 C42 31 32 35 21 47 Z" fill="#f1f5f9"/>
                    <circle cx="22.5" cy="60.5" r="2.4" fill="#ffffff"/>
                    <circle cx="77.5" cy="60.5" r="2.4" fill="#ffffff"/>
                </g>
                ${renderSparkleCorner("#fda4af", true)}
            `;

        case "chibi-grandpa":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="43" rx="30" ry="23" fill="#cbd5e1"/>
                    ${renderChibiShirt("#059669", "#d1fae5", `<path d="M46 77 L50 86 L54 77" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>`)}
                    ${renderChibiFace({ skin: "#ffe3cd", skinShadow: "#f1bf9c", eyeColor: "#1e293b", eyeGlow: "#34d399", mouth: "soft", glasses: "#64748b", mustache: true, uid })}
                    <path d="M21 45 C23 24 36 18 50 18 C64 18 77 24 79 45 C70 35 60 32 50 34 C40 32 30 35 21 45 Z" fill="#e2e8f0"/>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-blossom":
            return `
                <g class="av-bob">
                    <path d="M18 55 C17 24 33 16 50 16 C67 16 83 24 82 55 C81 72 74 79 68 79 L32 79 C26 79 19 72 18 55 Z" fill="#f472b6"/>
                    ${renderChibiShirt("#ec4899", "#fce7f3")}
                    ${renderChibiFace({ skin: "#fff0e6", skinShadow: "#fbd0be", eyeColor: "#831843", eyeGlow: "#f9a8d4", mouth: "cat", uid })}
                    <path d="M20 47 C22 24 35 17 50 17 C65 17 78 24 80 47 C70 39 61 38 54 43 L49 36 C40 39 30 39 20 47 Z" fill="#f9a8d4"/>
                    <g class="av-acc">
                        <circle cx="31" cy="33" r="4.5" fill="#ffffff"/>
                        <circle cx="31" cy="33" r="1.8" fill="#fde047"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fbcfe8", true)}
            `;

        case "chibi-star":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="43" rx="31" ry="26" fill="#312e81"/>
                    ${renderChibiShirt("#7c3aed", "#ede9fe")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f4c9b4", eyeColor: "#1e1b4b", eyeGlow: "#fde047", mouth: "happy", uid })}
                    <path d="M20 48 C21 24 35 16 50 16 C65 16 79 24 80 48 C70 38 61 35 52 41 L46 34 C37 37 28 40 20 48 Z" fill="#4338ca"/>
                    <g class="av-acc">
                        <path d="M66 31 L67.8 26.5 L69.6 31 L74 32.5 L69.6 34 L67.8 38.5 L66 34 L61.5 32.5 Z" fill="#fde047"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-chef":
            return `
                <g class="av-bob">
                    <ellipse cx="50" cy="44" rx="29" ry="22" fill="#7c2d12"/>
                    ${renderChibiShirt("#ffffff", "#fb923c", `<circle cx="50" cy="84" r="2.2" fill="#f97316"/><circle cx="50" cy="91" r="2.2" fill="#f97316"/>`)}
                    ${renderChibiFace({ skin: "#ffe5d1", skinShadow: "#f5c2a0", eyeColor: "#431407", eyeGlow: "#fb923c", mouth: "open", uid })}
                    <path d="M22 46 C24 30 36 25 50 25 C64 25 76 30 78 46 C68 38 58 37 50 40 C42 37 32 38 22 46 Z" fill="#9a3412"/>
                    <g class="av-acc">
                        <circle cx="37" cy="21" r="10" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
                        <circle cx="50" cy="17" r="11.5" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
                        <circle cx="63" cy="21" r="10" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
                        <rect x="27" y="25" width="46" height="9" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-artist":
            return `
                <g class="av-bob">
                    <path d="M18 54 C17 25 33 17 50 17 C67 17 83 25 82 54 L84 82 L16 82 Z" fill="#f59e0b"/>
                    ${renderChibiShirt("#0ea5e9", "#e0f2fe")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f7cab4", eyeColor: "#1e3a8a", eyeGlow: "#38bdf8", mouth: "happy", uid })}
                    <path d="M21 48 C23 26 36 19 50 19 C64 19 77 26 79 48 C68 37 58 34 50 39 C42 34 32 37 21 48 Z" fill="#fbbf24"/>
                    <g class="av-acc">
                        <ellipse cx="47" cy="22" rx="25" ry="11" fill="#34d399" transform="rotate(-10 47 22)"/>
                        <line x1="45" y1="12" x2="43" y2="7" stroke="#059669" stroke-width="3" stroke-linecap="round"/>
                    </g>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-puppy":
            return `
                <defs>
                    <radialGradient id="chPup_${uid}" cx="35%" cy="30%" r="72%">
                        <stop offset="0%" stop-color="#fef3c7"/>
                        <stop offset="55%" stop-color="#f59e0b"/>
                        <stop offset="100%" stop-color="#d97706"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <path d="M26 96 C29 80 39 76 50 76 C61 76 71 80 74 96 Z" fill="#f59e0b"/>
                    <path d="M35 80 Q50 88 65 80" fill="none" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>
                    <circle cx="50" cy="86" r="4" fill="#fde047"/>
                    <g class="av-ears">
                        <ellipse cx="21" cy="52" rx="10" ry="19" fill="#b45309" transform="rotate(14 21 52)"/>
                        <ellipse cx="79" cy="52" rx="10" ry="19" fill="#b45309" transform="rotate(-14 79 52)"/>
                    </g>
                    <ellipse cx="50" cy="53" rx="30" ry="27" fill="url(#chPup_${uid})"/>
                    <ellipse cx="50" cy="62" rx="15" ry="11" fill="#fffbeb"/>
                    <g class="av-eyes">
                        <ellipse cx="38" cy="50" rx="5.2" ry="6" fill="#1e1b4b"/>
                        <ellipse cx="62" cy="50" rx="5.2" ry="6" fill="#1e1b4b"/>
                        <circle cx="39.8" cy="48" r="2" fill="#ffffff"/>
                        <circle cx="63.8" cy="48" r="2" fill="#ffffff"/>
                    </g>
                    <ellipse cx="29" cy="58" rx="5.2" ry="3" fill="#fb7185" opacity="0.55"/>
                    <ellipse cx="71" cy="58" rx="5.2" ry="3" fill="#fb7185" opacity="0.55"/>
                    <ellipse cx="50" cy="57" rx="4.6" ry="3.2" fill="#1e1b4b"/>
                    <path d="M44 62 Q47 66 50 62.5 Q53 66 56 62" fill="none" stroke="#1e1b4b" stroke-width="2.2" stroke-linecap="round"/>
                    <ellipse cx="50" cy="67" rx="3.8" ry="4.4" fill="#fb7185"/>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-kitty":
        default:
            return `
                <defs>
                    <radialGradient id="chKit_${uid}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="60%" stop-color="#ffedd5"/>
                        <stop offset="100%" stop-color="#fdba74"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <path d="M27 96 C30 80 39 76 50 76 C61 76 70 80 73 96 Z" fill="#fed7aa"/>
                    <path d="M36 80 Q50 87 64 80" fill="none" stroke="#f472b6" stroke-width="4.5" stroke-linecap="round"/>
                    <circle cx="50" cy="85" r="3.6" fill="#fde047"/>
                    <g class="av-ears">
                        <polygon points="21,45 26,18 44,34" fill="#fb923c"/>
                        <polygon points="26,40 29,25 39,35" fill="#fbcfe8"/>
                        <polygon points="79,45 74,18 56,34" fill="#fb923c"/>
                        <polygon points="74,40 71,25 61,35" fill="#fbcfe8"/>
                        <circle cx="67" cy="28" r="4.5" fill="#f472b6"/>
                    </g>
                    <ellipse cx="50" cy="55" rx="30" ry="26" fill="url(#chKit_${uid})"/>
                    <g class="av-eyes">
                        <ellipse cx="38" cy="52" rx="5.2" ry="6" fill="#1e1b4b"/>
                        <ellipse cx="62" cy="52" rx="5.2" ry="6" fill="#1e1b4b"/>
                        <circle cx="39.8" cy="50" r="2" fill="#ffffff"/>
                        <circle cx="63.8" cy="50" r="2" fill="#ffffff"/>
                    </g>
                    <ellipse cx="29" cy="59" rx="5.2" ry="3" fill="#fb7185" opacity="0.55"/>
                    <ellipse cx="71" cy="59" rx="5.2" ry="3" fill="#fb7185" opacity="0.55"/>
                    <polygon points="47,57 53,57 50,60.5" fill="#f472b6"/>
                    <path d="M44 62 Q47 66 50 62.5 Q53 66 56 62" fill="none" stroke="#431407" stroke-width="2.1" stroke-linecap="round"/>
                    <path d="M17 55 L26 57 M17 61 L26 60 M83 55 L74 57 M83 61 L74 60" stroke="#9a3412" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>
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
        case "baby-care":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="${uid}_btl" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#fffbeb"/><stop offset="100%" stop-color="#fde68a"/>
                        </linearGradient>
                    </defs>
                    <ellipse cx="50" cy="17" rx="8.5" ry="10.5" fill="#fde047" stroke="#ffffff" stroke-width="2.5"/>
                    <rect x="31" y="24" width="38" height="12" rx="6" fill="#f472b6" stroke="#ffffff" stroke-width="2.5"/>
                    <rect x="25" y="34" width="50" height="54" rx="18" fill="#ffffff" stroke="#fbcfe8" stroke-width="3.5"/>
                    <path d="M28 54 L72 54 L72 72 C72 80 65 85 57 85 L43 85 C35 85 28 80 28 72 Z" fill="url(#${uid}_btl)"/>
                    <line x1="62" y1="45" x2="68" y2="45" stroke="#f9a8d4" stroke-width="2.4" stroke-linecap="round"/>
                    <line x1="62" y1="53" x2="68" y2="53" stroke="#f9a8d4" stroke-width="2.4" stroke-linecap="round"/>
                    ${kwEyes(40, 60, 61, 3.2, 5)}
                    <path d="M84 18 L86.5 11 L89 18 L96 20.5 L89 23 L86.5 30 L84 23 L77 20.5 Z" fill="#fef08a"/>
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
        case "school":
        case "school-work":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <path d="M36 26 C36 14 64 14 64 26" fill="none" stroke="#3b82f6" stroke-width="7" stroke-linecap="round"/>
                    <rect x="20" y="26" width="60" height="60" rx="22" fill="#60a5fa" stroke="#ffffff" stroke-width="3.5"/>
                    <rect x="30" y="56" width="40" height="22" rx="10" fill="#dbeafe"/>
                    ${kwEyes(39, 61, 43, 3.2, 6)}
                    <path d="M84 18 L86 12 L88 18 L94 20 L88 22 L86 28 L84 22 L78 20 Z" fill="#fef08a"/>
                </svg>
            `;
        case "work":
            return `
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="${uid}_wk" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#2dd4bf"/><stop offset="100%" stop-color="#4f46e5"/>
                        </linearGradient>
                    </defs>
                    <path d="M36 30 L36 21 C36 16 64 16 64 21 L64 30" fill="none" stroke="#0d9488" stroke-width="7" stroke-linecap="round"/>
                    <rect x="14" y="29" width="72" height="54" rx="18" fill="url(#${uid}_wk)" stroke="#ffffff" stroke-width="3.5"/>
                    <path d="M16 48 Q50 61 84 48" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="3.5" stroke-linecap="round"/>
                    <rect x="43" y="45" width="14" height="10" rx="4" fill="#fde047" stroke="#ffffff" stroke-width="2"/>
                    ${kwEyes(37, 63, 66, 3.1, 6)}
                    <path d="M85 16 L87 10 L89 16 L95 18 L89 20 L87 26 L85 20 L79 18 Z" fill="#fef08a"/>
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
                <ellipse cx="70" cy="116" rx="34" ry="7" fill="rgba(15, 23, 42, 0.16)"/>
                <g class="kw-del-sparkles">
                    <path d="M20 34 L23 26 L26 34 L34 37 L26 40 L23 48 L20 40 L12 37 Z" fill="#fde047"/>
                    <path d="M116 28 L119 20 L122 28 L130 31 L122 34 L119 42 L116 34 L108 31 Z" fill="#f472b6"/>
                    <path d="M110 78 C110 78 102 72.5 102 68.5 C102 66.2 103.8 64.5 106 64.5 C107.6 64.5 109 65.4 110 66.8 C111 65.4 112.4 64.5 114 64.5 C116.2 64.5 118 66.2 118 68.5 C118 72.5 110 78 110 78 Z" fill="#fb7185"/>
                </g>
                <g class="kw-del-body">
                    <ellipse cx="44" cy="30" rx="10" ry="18" transform="rotate(-14 44 30)" fill="url(#${uid}_body)" stroke="#334155" stroke-width="3"/>
                    <ellipse cx="44" cy="31" rx="5" ry="10" transform="rotate(-14 44 31)" fill="#fda4af"/>
                    <ellipse cx="96" cy="30" rx="10" ry="18" transform="rotate(14 96 30)" fill="url(#${uid}_body)" stroke="#334155" stroke-width="3"/>
                    <ellipse cx="96" cy="31" rx="5" ry="10" transform="rotate(14 96 31)" fill="#fda4af"/>
                    <rect x="28" y="34" width="84" height="74" rx="36" fill="url(#${uid}_body)" stroke="#334155" stroke-width="3"/>
                    <ellipse cx="52" cy="48" rx="16" ry="6" fill="rgba(255,255,255,0.72)" transform="rotate(-14 52 48)"/>
                    <ellipse cx="44" cy="96" rx="9" ry="6" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
                    <ellipse cx="96" cy="96" rx="9" ry="6" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
                    <ellipse cx="43" cy="76" rx="7" ry="4" fill="#fb7185" opacity="0.65"/>
                    <ellipse cx="97" cy="76" rx="7" ry="4" fill="#fb7185" opacity="0.65"/>

                    <g class="kw-del-face-default">
                        <g class="kw-eyes">
                            <circle cx="53" cy="67" r="5.5" fill="#1e1b4b"/>
                            <circle cx="87" cy="67" r="5.5" fill="#1e1b4b"/>
                            <circle cx="55" cy="64.8" r="2" fill="#ffffff"/>
                            <circle cx="89" cy="64.8" r="2" fill="#ffffff"/>
                        </g>
                        <circle cx="70" cy="77" r="3.8" fill="none" stroke="#1e1b4b" stroke-width="2.8"/>
                        <path class="kw-del-sweat" d="M104 48 C104 48 98 56 98 60 C98 63.3 100.7 66 104 66 C107.3 66 110 63.3 110 60 C110 56 104 48 104 48 Z" fill="#38bdf8" stroke="#ffffff" stroke-width="2"/>
                    </g>

                    <g class="kw-del-face-happy">
                        <path d="M46 68 Q53 60 60 68 M80 68 Q87 60 94 68" fill="none" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
                        <path d="M62 74 Q70 84 78 74 Z" fill="#f43f5e"/>
                    </g>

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
// 75 KAWAII PRODUCT ICONS (Vegetables, Fruits, Proteins, Pantry, Drinks, Snacks, Baby & Home)
// ============================================================================

export const KAWAII_PRODUCT_ICONS = [
    { id: "baby",         label: "Baby Milk",    bg: "#fef3c7", keywords: ["breast milk", "liquid gold", "pumped", "formula", "bottle"] },
    { id: "puree",        label: "Baby Puree",   bg: "#ffedd5", keywords: ["baby food", "puree", "pouch", "puffs", "gerber", "mash"] },
    { id: "babycare",     label: "Baby Care",    bg: "#fce7f3", keywords: ["diaper", "wipes", "pacifier", "stroller", "crib", "nursery", "baby"] },
    { id: "sweetpotato",  label: "Sweet Potato", bg: "#ffedd5", keywords: ["sweet potato", "yam", "taro", "ube"] },
    { id: "potato",       label: "Potato",       bg: "#fef3c7", keywords: ["potato", "potatoes", "spud", "russet", "yukon", "fries", "tater", "hashbrown"] },
    { id: "onion",        label: "Onion",        bg: "#f3e8ff", keywords: ["onion", "shallot", "scallion", "green onion", "leek", "chive"] },
    { id: "garlic",       label: "Garlic",       bg: "#fef9c3", keywords: ["garlic", "ginger", "turmeric"] },
    { id: "carrot",       label: "Carrot",       bg: "#ffedd5", keywords: ["carrot", "radish", "turnip", "parsnip", "beet"] },
    { id: "corn",         label: "Corn",         bg: "#fef9c3", keywords: ["corn", "sweetcorn", "cob"] },
    { id: "mushroom",     label: "Mushroom",     bg: "#f5f0e6", keywords: ["mushroom", "shiitake", "enoki", "portobello", "cremini"] },
    { id: "bellpepper",   label: "Bell Pepper",  bg: "#fee2e2", keywords: ["bell pepper", "sweet pepper", "capsicum"] },
    { id: "chili",        label: "Chili",        bg: "#ffe4e6", keywords: ["chili", "jalapeno", "jalapeño", "habanero", "serrano", "cayenne", "hot pepper"] },
    { id: "cucumber",     label: "Cucumber",     bg: "#dcfce7", keywords: ["cucumber", "zucchini", "pickle", "squash", "courgette"] },
    { id: "eggplant",     label: "Eggplant",     bg: "#f3e8ff", keywords: ["eggplant", "aubergine"] },
    { id: "pumpkin",      label: "Pumpkin",      bg: "#ffedd5", keywords: ["pumpkin", "butternut", "gourd"] },
    { id: "tomato",       label: "Tomato",       bg: "#fee2e2", keywords: ["tomato", "salsa", "marinara"] },
    { id: "avocado",      label: "Avocado",      bg: "#dcfce7", keywords: ["avocado", "guac", "kiwi"] },
    { id: "lettuce",      label: "Lettuce",      bg: "#dcfce7", keywords: ["lettuce", "spinach", "kale", "cabbage", "bok choy", "arugula", "salad", "greens", "cilantro", "parsley", "basil", "herb"] },
    { id: "broccoli",     label: "Broccoli",     bg: "#d1fae5", keywords: ["broccoli", "cauliflower", "asparagus", "celery", "brussels", "veggie", "vegetable", "produce"] },
    { id: "watermelon",   label: "Watermelon",   bg: "#ffe4e6", keywords: ["watermelon", "melon", "cantaloupe", "honeydew"] },
    { id: "pineapple",    label: "Pineapple",    bg: "#fef9c3", keywords: ["pineapple"] },
    { id: "strawberry",   label: "Berry",        bg: "#ffe4e6", keywords: ["strawberr", "blueberr", "raspberr", "blackberr", "cranberr", "berry", "berries", "cherry", "cherries"] },
    { id: "grapes",       label: "Grapes",       bg: "#f3e8ff", keywords: ["grape", "grapes", "raisin"] },
    { id: "orange",       label: "Orange",       bg: "#ffedd5", keywords: ["orange", "tangerine", "clementine", "mandarin", "grapefruit", "pomelo"] },
    { id: "lemon",        label: "Lemon",        bg: "#fef9c3", keywords: ["lemon", "lime", "yuzu", "citrus"] },
    { id: "peach",        label: "Peach",        bg: "#ffe4e6", keywords: ["peach", "nectarine", "plum", "apricot", "persimmon"] },
    { id: "mango",        label: "Mango",        bg: "#fef3c7", keywords: ["mango", "papaya", "guava", "passionfruit"] },
    { id: "pear",         label: "Pear",         bg: "#ecfccb", keywords: ["pear", "quince"] },
    { id: "apple",        label: "Apple",        bg: "#fee2e2", keywords: ["apple", "fruit"] },
    { id: "banana",       label: "Banana",       bg: "#fef9c3", keywords: ["banana", "plantain"] },
    { id: "icecream",     label: "Ice Cream",    bg: "#fce7f3", keywords: ["ice cream", "gelato", "popsicle", "sorbet", "sundae"] },
    { id: "peanutbutter", label: "Nut Butter",   bg: "#fef3c7", keywords: ["peanut butter", "almond butter", "nutella", "tahini", "spread"] },
    { id: "milk",         label: "Milk",         bg: "#e0f2fe", keywords: ["oat milk", "soy milk", "almond milk", "coconut milk", "whole milk", "heavy cream", "half and half", "creamer", "dairy", "milk"] },
    { id: "butter",       label: "Butter",       bg: "#fef9c3", keywords: ["butter", "ghee", "margarine"] },
    { id: "cheese",       label: "Cheese",       bg: "#fef3c7", keywords: ["cheese", "cheddar", "mozzarella", "parmesan", "feta", "brie", "gouda"] },
    { id: "yogurt",       label: "Yogurt",       bg: "#fce7f3", keywords: ["yogurt", "yoghurt", "kefir", "pudding", "parfait"] },
    { id: "eggs",         label: "Eggs",         bg: "#fef9c3", keywords: ["egg", "eggs", "omelet", "omelette", "frittata"] },
    { id: "shrimp",       label: "Shrimp",       bg: "#ffedd5", keywords: ["shrimp", "prawn", "lobster", "crab", "clam", "mussel", "oyster", "scallop"] },
    { id: "fish",         label: "Seafood",      bg: "#e0f2fe", keywords: ["fish", "salmon", "tuna", "cod", "tilapia", "mackerel", "sushi", "sashimi", "seafood"] },
    { id: "bacon",        label: "Bacon",        bg: "#ffe4e6", keywords: ["bacon", "sausage", "hot dog", "pepperoni", "salami", "ham", "chorizo"] },
    { id: "meat",         label: "Meat",         bg: "#ffe4e6", keywords: ["beef", "steak", "pork", "lamb", "brisket", "ribs", "burger", "ground", "meat"] },
    { id: "chicken",      label: "Poultry",      bg: "#ffedd5", keywords: ["chicken", "turkey", "duck", "wing", "breast", "thigh", "nugget", "poultry", "protein"] },
    { id: "tofu",         label: "Tofu",         bg: "#f5f5f4", keywords: ["tofu", "tempeh", "edamame", "seitan"] },
    { id: "beans",        label: "Beans",        bg: "#ffedd5", keywords: ["bean", "beans", "lentil", "chickpea", "hummus", "pea", "peas", "legume"] },
    { id: "croissant",    label: "Pastry",       bg: "#fef3c7", keywords: ["croissant", "bagel", "muffin", "donut", "doughnut", "scone", "danish", "pastry", "pancake", "waffle"] },
    { id: "bread",        label: "Bread",        bg: "#fef3c7", keywords: ["bread", "toast", "loaf", "baguette", "bun", "tortilla", "pita", "naan", "wrap", "sandwich", "bakery"] },
    { id: "cereal",       label: "Oats/Cereal",  bg: "#fef3c7", keywords: ["oat", "oatmeal", "cereal", "granola", "muesli", "porridge"] },
    { id: "flour",        label: "Baking",       bg: "#f5f5f4", keywords: ["flour", "sugar", "baking", "yeast", "cornstarch", "starch"] },
    { id: "rice",         label: "Rice/Grain",   bg: "#f3f4f6", keywords: ["rice", "quinoa", "couscous", "barley", "grain", "congee", "risotto", "bowl"] },
    { id: "pasta",        label: "Noodles",      bg: "#fef9c3", keywords: ["pasta", "noodle", "spaghetti", "ramen", "macaroni", "udon", "pho", "soba", "penne"] },
    { id: "oil",          label: "Oil",          bg: "#fef9c3", keywords: ["olive oil", "avocado oil", "sesame oil", "vegetable oil", "cooking oil", "oil", "vinegar"] },
    { id: "honey",        label: "Honey/Jam",    bg: "#fef3c7", keywords: ["honey", "maple", "syrup", "jam", "jelly", "marmalade"] },
    { id: "spices",       label: "Spices",       bg: "#ffedd5", keywords: ["salt", "black pepper", "peppercorn", "spice", "seasoning", "cinnamon", "paprika", "cumin", "oregano", "curry powder"] },
    { id: "sauce",        label: "Sauce",        bg: "#fee2e2", keywords: ["soy sauce", "ketchup", "mustard", "mayo", "mayonnaise", "dressing", "bbq", "sriracha", "teriyaki", "oyster sauce", "fish sauce", "sauce", "miso"] },
    { id: "soup",         label: "Soup/Can",     bg: "#ffedd5", keywords: ["soup", "broth", "stock", "stew", "curry", "can", "canned"] },
    { id: "frozen",       label: "Frozen",       bg: "#e0f2fe", keywords: ["frozen", "dumpling", "gyoza", "dim sum", "pizza", "ice"] },
    { id: "boba",         label: "Boba/Shake",   bg: "#fce7f3", keywords: ["boba", "bubble tea", "milk tea", "smoothie", "milkshake", "frappe"] },
    { id: "tea",          label: "Tea/Matcha",   bg: "#dcfce7", keywords: ["matcha", "green tea", "black tea", "herbal tea", "chai", "tea"] },
    { id: "coffee",       label: "Coffee",       bg: "#f5f0e6", keywords: ["coffee", "latte", "espresso", "cappuccino", "cold brew", "mocha", "cocoa"] },
    { id: "water",        label: "Water",        bg: "#e0f2fe", keywords: ["water", "seltzer", "mineral", "electrolyte"] },
    { id: "juice",        label: "Juice",        bg: "#ffedd5", keywords: ["juice", "lemonade", "cider", "punch"] },
    { id: "soda",         label: "Soda",         bg: "#fee2e2", keywords: ["soda", "cola", "sparkling", "kombucha", "ginger ale", "coke", "sprite"] },
    { id: "drink",        label: "Drink",        bg: "#cffafe", keywords: ["drink", "beverage"] },
    { id: "chips",        label: "Chips",        bg: "#fef3c7", keywords: ["chip", "chips", "cracker", "pretzel", "nacho", "crisp"] },
    { id: "popcorn",      label: "Popcorn",      bg: "#fee2e2", keywords: ["popcorn"] },
    { id: "chocolate",    label: "Chocolate",    bg: "#f5e6d8", keywords: ["chocolate", "brownie", "truffle", "fudge", "candy", "gummy"] },
    { id: "cake",         label: "Cake",         bg: "#fce7f3", keywords: ["cake", "cupcake", "pie", "tart", "dessert", "cheesecake"] },
    { id: "nuts",         label: "Nuts/Seeds",   bg: "#fef3c7", keywords: ["nut", "nuts", "almond", "walnut", "cashew", "pistachio", "peanut", "pecan", "trail mix", "seed", "chia", "flax"] },
    { id: "snack",        label: "Cookie/Snack", bg: "#fef3c7", keywords: ["cookie", "biscuit", "snack", "granola bar", "protein bar", "bar", "macaron"] },
    { id: "laundry",      label: "Laundry",      bg: "#dbeafe", keywords: ["laundry", "detergent", "softener", "bleach", "dryer sheet", "stain"] },
    { id: "paper",        label: "Paper Goods",  bg: "#f1f5f9", keywords: ["paper towel", "toilet paper", "tissue", "napkin", "foil", "parchment", "ziploc", "trash bag"] },
    { id: "cleaning",     label: "Cleaning",     bg: "#cffafe", keywords: ["soap", "dish soap", "shampoo", "conditioner", "toothpaste", "lotion", "sponge", "clean", "household"] },
    { id: "pet",          label: "Pet",          bg: "#ffedd5", keywords: ["dog", "cat", "pet", "kibble", "litter", "treat"] },
    { id: "medicine",     label: "Vitamins",     bg: "#ede9fe", keywords: ["vitamin", "supplement", "medicine", "prenatal", "pill", "iron", "calcium", "probiotic", "health", "pharmacy"] },
    { id: "pantry",       label: "Pantry",       bg: "#ede9fe", keywords: ["pantry", "grocery", "other", "box", "bag"] }
];

const CATEGORY_TO_DEFAULT_ICON = {
    "breast milk stash": "baby",
    "vegetables": "broccoli",
    "produce": "broccoli",
    "vege": "broccoli",
    "fruits": "strawberry",
    "fruit": "strawberry",
    "dairy & eggs": "milk",
    "dairy": "milk",
    "diary": "milk",
    "meat & poultry": "meat",
    "protein": "chicken",
    "meat": "meat",
    "seafood & fish": "fish",
    "seafood": "fish",
    "bakery & bread": "bread",
    "bakery": "bread",
    "grains, rice & pasta": "rice",
    "grain": "rice",
    "pantry & dry goods": "pantry",
    "pantry": "pantry",
    "canned & jarred": "soup",
    "sauces, oils & spices": "sauce",
    "frozen foods": "frozen",
    "frozen": "frozen",
    "deli & prepared": "chicken",
    "beverages & drinks": "drink",
    "beverages": "drink",
    "drinks": "drink",
    "coffee & tea": "coffee",
    "breakfast & cereal": "cereal",
    "plant-based & tofu": "tofu",
    "baking supplies": "flour",
    "snacks & sweets": "snack",
    "snacks": "snack",
    "snack": "snack",
    "soup": "soup",
    "household & cleaning": "cleaning",
    "household": "cleaning",
    "baby & kids": "babycare",
    "baby": "baby",
    "health & personal care": "medicine",
    "health": "medicine",
    "pet food & care": "pet",
    "pet": "pet",
    "dog": "pet"
};

export function guessProductIcon(name = "", category = "") {
    const text = String(name || "").toLowerCase();
    if (text) {
        if (text.includes("breast milk") || text.includes("liquid gold") || text.includes("pumped")) {
            return "baby";
        }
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
        case "potato":
            return `
                <path d="M20 56 C16 36 32 22 52 24 C74 26 86 42 82 62 C78 82 58 88 38 84 C24 81 22 70 20 56 Z" fill="#d9a066" stroke="#a16207" stroke-width="3.5"/>
                <ellipse cx="36" cy="36" rx="10" ry="4.5" fill="rgba(255,255,255,0.34)" transform="rotate(-18 36 36)"/>
                <circle cx="29" cy="68" r="2.2" fill="#92400e" opacity="0.55"/>
                <circle cx="71" cy="42" r="2.4" fill="#92400e" opacity="0.55"/>
                <circle cx="67" cy="72" r="2" fill="#92400e" opacity="0.55"/>
                ${kwEyes(40, 60, 55, 3.2, 5)}
            `;
        case "sweetpotato":
            return `
                <path d="M16 66 C14 52 30 28 56 22 C74 18 86 28 84 44 C82 62 60 82 34 84 C22 85 18 76 16 66 Z" fill="#ea580c" stroke="#9a3412" stroke-width="3.5"/>
                <ellipse cx="42" cy="37" rx="10" ry="4" fill="rgba(255,255,255,0.3)" transform="rotate(-24 42 37)"/>
                <circle cx="68" cy="38" r="2" fill="#7c2d12" opacity="0.5"/>
                <circle cx="32" cy="70" r="2" fill="#7c2d12" opacity="0.5"/>
                ${kwEyes(42, 60, 54, 3.1, 5)}
            `;
        case "onion":
            return `
                <path d="M50 24 Q42 10 38 14 M50 24 Q58 10 62 14 M50 24 L50 10" fill="none" stroke="#4ade80" stroke-width="4.5" stroke-linecap="round"/>
                <path d="M50 24 C34 32 18 46 18 64 C18 80 32 88 50 88 C68 88 82 80 82 64 C82 46 66 32 50 24 Z" fill="#c084fc" stroke="#7e22ce" stroke-width="3.5"/>
                <path d="M50 26 C38 38 34 62 38 86 M50 26 C62 38 66 62 62 86" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2.5"/>
                ${kwEyes(40, 60, 60, 3.1, 5)}
            `;
        case "garlic":
            return `
                <path d="M50 14 C46 28 20 38 20 62 C20 79 34 86 50 86 C66 86 80 79 80 62 C80 38 54 28 50 14 Z" fill="#fffbeb" stroke="#d6d3d1" stroke-width="3.5"/>
                <path d="M50 22 C38 36 34 60 36 84 M50 22 C62 36 66 60 64 84" fill="none" stroke="#e7e5e4" stroke-width="3"/>
                ${kwEyes(40, 60, 59, 3.1, 5)}
            `;
        case "corn":
            return `
                <ellipse cx="50" cy="46" rx="22" ry="34" fill="#fde047" stroke="#eab308" stroke-width="3.5"/>
                <path d="M36 26 L36 62 M50 18 L50 64 M64 26 L64 62 M30 36 L70 36" stroke="#f59e0b" stroke-width="2" opacity="0.45"/>
                <path d="M22 50 C20 74 34 88 50 88 C38 78 36 62 38 50 Z" fill="#4ade80" stroke="#16a34a" stroke-width="2.5"/>
                <path d="M78 50 C80 74 66 88 50 88 C62 78 64 62 62 50 Z" fill="#22c55e" stroke="#16a34a" stroke-width="2.5"/>
                ${kwEyes(41, 59, 49, 3, 5)}
            `;
        case "mushroom":
            return `
                <rect x="34" y="50" width="32" height="36" rx="14" fill="#fef3c7" stroke="#d6d3d1" stroke-width="3"/>
                <path d="M14 54 C14 26 30 16 50 16 C70 16 86 26 86 54 C86 60 14 60 14 54 Z" fill="#fb7185" stroke="#ffffff" stroke-width="3.5"/>
                <circle cx="32" cy="34" r="6" fill="#ffffff" opacity="0.88"/>
                <circle cx="68" cy="36" r="5" fill="#ffffff" opacity="0.88"/>
                <circle cx="50" cy="25" r="4.5" fill="#ffffff" opacity="0.88"/>
                ${kwEyes(42, 58, 69, 2.8, 4)}
            `;
        case "bellpepper":
            return `
                <path d="M50 26 Q50 13 58 14" fill="none" stroke="#16a34a" stroke-width="5.5" stroke-linecap="round"/>
                <ellipse cx="32" cy="58" rx="17" ry="27" fill="#ef4444" stroke="#ffffff" stroke-width="2.5"/>
                <ellipse cx="68" cy="58" rx="17" ry="27" fill="#ef4444" stroke="#ffffff" stroke-width="2.5"/>
                <ellipse cx="50" cy="58" rx="20" ry="29" fill="#f87171" stroke="#ffffff" stroke-width="2.5"/>
                ${kwEyes(40, 60, 56, 3.2, 5)}
            `;
        case "chili":
            return `
                <path d="M66 24 Q74 12 82 18" fill="none" stroke="#16a34a" stroke-width="5.5" stroke-linecap="round"/>
                <path d="M22 76 C44 88 78 66 76 28 C66 22 56 26 56 34 C54 54 38 64 20 66 C16 68 18 74 22 76 Z" fill="#ef4444" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                ${kwEyes(47, 61, 56, 2.8, 4)}
            `;
        case "cucumber":
            return `
                <rect x="30" y="14" width="40" height="74" rx="20" transform="rotate(-14 50 51)" fill="#4ade80" stroke="#15803d" stroke-width="3.5"/>
                <circle cx="38" cy="30" r="2.2" fill="#15803d" opacity="0.45"/>
                <circle cx="62" cy="68" r="2.2" fill="#15803d" opacity="0.45"/>
                ${kwEyes(41, 59, 51, 3, 5)}
            `;
        case "eggplant":
            return `
                <path d="M50 18 C38 22 24 44 22 64 C20 80 34 88 50 88 C66 88 78 78 78 60 C78 40 62 22 50 18 Z" fill="#9333ea" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M36 28 Q50 12 64 28 L56 34 L50 26 L44 34 Z" fill="#22c55e" stroke="#15803d" stroke-width="2"/>
                <ellipse cx="36" cy="48" rx="4.5" ry="10" fill="rgba(255,255,255,0.32)" transform="rotate(14 36 48)"/>
                ${kwEyes(40, 60, 60, 3.1, 5)}
            `;
        case "pumpkin":
            return `
                <path d="M50 26 Q52 13 60 15" fill="none" stroke="#15803d" stroke-width="6" stroke-linecap="round"/>
                <ellipse cx="30" cy="58" rx="18" ry="26" fill="#ea580c" stroke="#ffffff" stroke-width="2.5"/>
                <ellipse cx="70" cy="58" rx="18" ry="26" fill="#ea580c" stroke="#ffffff" stroke-width="2.5"/>
                <ellipse cx="50" cy="58" rx="22" ry="28" fill="#fb923c" stroke="#ffffff" stroke-width="2.5"/>
                ${kwEyes(40, 60, 56, 3.2, 5)}
            `;
        case "lettuce":
            return `
                <circle cx="30" cy="44" r="20" fill="#86efac" stroke="#22c55e" stroke-width="2.5"/>
                <circle cx="70" cy="44" r="20" fill="#86efac" stroke="#22c55e" stroke-width="2.5"/>
                <circle cx="50" cy="34" r="22" fill="#4ade80" stroke="#22c55e" stroke-width="2.5"/>
                <circle cx="50" cy="58" r="26" fill="#bbf7d0" stroke="#22c55e" stroke-width="3"/>
                ${kwEyes(40, 60, 56, 3.2, 5)}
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
        case "orange":
            return `
                <path d="M50 24 Q64 12 72 22 Q60 30 50 24 Z" fill="#4ade80" stroke="#16a34a" stroke-width="2"/>
                <circle cx="50" cy="56" r="32" fill="#fb923c" stroke="#ffffff" stroke-width="3.5"/>
                <ellipse cx="36" cy="40" rx="8" ry="4" fill="rgba(255,255,255,0.4)" transform="rotate(-24 36 40)"/>
                ${kwEyes(39, 61, 56, 3.3, 6)}
            `;
        case "lemon":
            return `
                <path d="M16 54 C24 30 76 30 84 54 C76 78 24 78 16 54 Z" fill="#fde047" stroke="#eab308" stroke-width="3.5" stroke-linejoin="round"/>
                <ellipse cx="38" cy="43" rx="10" ry="3.8" fill="rgba(255,255,255,0.5)" transform="rotate(-12 38 43)"/>
                ${kwEyes(40, 60, 54, 3.1, 5)}
            `;
        case "grapes":
            return `
                <path d="M50 22 Q54 12 62 14" fill="none" stroke="#16a34a" stroke-width="5" stroke-linecap="round"/>
                <circle cx="34" cy="38" r="13" fill="#a855f7" stroke="#ffffff" stroke-width="2"/>
                <circle cx="50" cy="36" r="13" fill="#c084fc" stroke="#ffffff" stroke-width="2"/>
                <circle cx="66" cy="38" r="13" fill="#a855f7" stroke="#ffffff" stroke-width="2"/>
                <circle cx="40" cy="56" r="14" fill="#9333ea" stroke="#ffffff" stroke-width="2"/>
                <circle cx="60" cy="56" r="14" fill="#a855f7" stroke="#ffffff" stroke-width="2"/>
                <circle cx="50" cy="72" r="13" fill="#c084fc" stroke="#ffffff" stroke-width="2"/>
                ${kwEyes(41, 59, 54, 3, 5)}
            `;
        case "watermelon":
            return `
                <path d="M14 42 C14 78 86 78 86 42 Z" fill="#22c55e" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                <path d="M21 44 C21 70 79 70 79 44 Z" fill="#fb7185"/>
                <circle cx="32" cy="52" r="2.2" fill="#1e1b4b"/><circle cx="68" cy="52" r="2.2" fill="#1e1b4b"/>
                ${kwEyes(42, 58, 54, 2.9, 4)}
            `;
        case "peach":
            return `
                <path d="M50 24 Q64 12 72 24 Q60 32 50 24 Z" fill="#4ade80" stroke="#16a34a" stroke-width="2"/>
                <path d="M50 24 C32 24 18 42 20 62 C22 80 42 88 50 88 C58 88 78 80 80 62 C82 42 68 24 50 24 Z" fill="#fda4af" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M50 24 Q42 46 50 70" fill="none" stroke="#fb7185" stroke-width="2.5" opacity="0.45"/>
                ${kwEyes(39, 61, 56, 3.2, 6)}
            `;
        case "mango":
            return `
                <path d="M54 20 Q68 12 74 22 Q62 28 54 20 Z" fill="#4ade80"/>
                <path d="M52 22 C32 22 18 44 24 68 C28 84 48 90 62 82 C78 72 80 44 68 28 C64 23 58 22 52 22 Z" fill="#fbbf24" stroke="#f59e0b" stroke-width="3.5"/>
                <ellipse cx="40" cy="40" rx="8" ry="4" fill="#fb7185" opacity="0.35" transform="rotate(-24 40 40)"/>
                ${kwEyes(41, 60, 56, 3.1, 5)}
            `;
        case "pineapple":
            return `
                <path d="M50 32 L34 12 L46 24 L50 8 L54 24 L66 12 Z" fill="#22c55e" stroke="#15803d" stroke-width="2" stroke-linejoin="round"/>
                <ellipse cx="50" cy="60" rx="26" ry="29" fill="#fde047" stroke="#eab308" stroke-width="3.5"/>
                <path d="M32 42 L68 78 M68 42 L32 78" stroke="#f59e0b" stroke-width="2" opacity="0.35"/>
                ${kwEyes(40, 60, 59, 3.1, 5)}
            `;
        case "pear":
            return `
                <path d="M50 18 Q52 10 58 12" fill="none" stroke="#92400e" stroke-width="4.5" stroke-linecap="round"/>
                <path d="M50 20 C40 20 36 34 32 44 C22 56 22 86 50 86 C78 86 78 56 68 44 C64 34 60 20 50 20 Z" fill="#bef264" stroke="#65a30d" stroke-width="3.5"/>
                ${kwEyes(40, 60, 62, 3.1, 5)}
            `;
        case "milk":
            return `
                <rect x="26" y="34" width="48" height="54" rx="10" fill="#ffffff" stroke="#38bdf8" stroke-width="3.5"/>
                <path d="M26 36 L38 18 L62 18 L74 36 Z" fill="#bae6fd" stroke="#38bdf8" stroke-width="3" stroke-linejoin="round"/>
                <rect x="38" y="11" width="24" height="8" rx="4" fill="#38bdf8"/>
                <rect x="28" y="42" width="44" height="14" fill="#e0f2fe"/>
                ${kwEyes(40, 60, 62, 3.1, 5)}
            `;
        case "butter":
            return `
                <rect x="14" y="54" width="72" height="28" rx="10" fill="#e0f2fe" stroke="#38bdf8" stroke-width="3"/>
                <rect x="22" y="30" width="56" height="36" rx="10" fill="#fef08a" stroke="#eab308" stroke-width="3.5"/>
                ${kwEyes(40, 60, 48, 3, 5)}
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
        case "icecream":
            return `
                <polygon points="32,54 68,54 50,92" fill="#fcd34d" stroke="#d97706" stroke-width="3" stroke-linejoin="round"/>
                <circle cx="50" cy="38" r="24" fill="#fbcfe8" stroke="#ffffff" stroke-width="3"/>
                <circle cx="50" cy="14" r="6" fill="#fb7185"/>
                ${kwEyes(40, 60, 40, 3.1, 5)}
            `;
        case "meat":
            return `
                <path d="M20 58 C18 34 40 20 62 24 C82 28 88 52 78 72 C68 88 24 84 20 58 Z" fill="#f43f5e" stroke="#ffffff" stroke-width="4.5"/>
                <ellipse cx="38" cy="44" rx="9" ry="7" fill="#ffffff"/>
                ${kwEyes(46, 66, 56, 3, 5)}
            `;
        case "bacon":
            return `
                <path d="M18 36 Q34 22 50 36 T82 36 L82 68 Q66 82 50 68 T18 68 Z" fill="#fb7185" stroke="#be123c" stroke-width="3.5" stroke-linejoin="round"/>
                <path d="M20 48 Q35 36 50 48 T80 48" fill="none" stroke="#fff1f2" stroke-width="6.5"/>
                ${kwEyes(40, 60, 54, 3, 5)}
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
        case "shrimp":
            return `
                <path d="M72 72 C88 52 76 22 48 22 C24 22 18 46 32 62 C40 70 54 68 58 58 C62 48 52 40 44 46" fill="none" stroke="#fb923c" stroke-width="22" stroke-linecap="round"/>
                <polygon points="62,76 80,68 78,86" fill="#f97316"/>
                ${kwEyes(34, 48, 38, 2.7, 4)}
            `;
        case "tofu":
            return `
                <rect x="20" y="26" width="60" height="54" rx="14" fill="#fffbeb" stroke="#d6d3d1" stroke-width="3.5"/>
                <ellipse cx="44" cy="36" rx="14" ry="4" fill="#ffffff" opacity="0.8"/>
                ${kwEyes(40, 60, 54, 3.2, 5)}
            `;
        case "beans":
            return `
                <ellipse cx="36" cy="52" rx="18" ry="26" transform="rotate(-18 36 52)" fill="#b45309" stroke="#ffffff" stroke-width="3"/>
                <ellipse cx="64" cy="56" rx="18" ry="26" transform="rotate(16 64 56)" fill="#d97706" stroke="#ffffff" stroke-width="3"/>
                ${kwEyes(56, 71, 56, 2.7, 4)}
            `;
        case "croissant":
            return `
                <path d="M16 64 C20 30 80 30 84 64 C76 74 66 64 50 64 C34 64 24 74 16 64 Z" fill="#f59e0b" stroke="#b45309" stroke-width="3.5" stroke-linejoin="round"/>
                <path d="M36 37 L32 62 M64 37 L68 62" stroke="#b45309" stroke-width="2.5" opacity="0.5"/>
                ${kwEyes(41, 59, 50, 3, 5)}
            `;
        case "bread":
            return `
                <path d="M20 42 C14 26 30 16 50 16 C70 16 86 26 80 42 L78 82 C78 86 22 86 22 82 Z" fill="#fde68a" stroke="#d97706" stroke-width="4.5" stroke-linejoin="round"/>
                ${kwEyes(39, 61, 54, 3.3, 6)}
            `;
        case "cereal":
            return `
                <circle cx="36" cy="40" r="8" fill="#fbbf24"/><circle cx="52" cy="36" r="8" fill="#fb923c"/><circle cx="66" cy="42" r="8" fill="#fde047"/>
                <path d="M16 48 L84 48 C82 78 68 88 50 88 C32 88 18 78 16 48 Z" fill="#38bdf8" stroke="#ffffff" stroke-width="3.5"/>
                ${kwEyes(39, 61, 66, 3.1, 5)}
            `;
        case "flour":
            return `
                <path d="M30 22 L70 22 L76 84 C76 88 24 88 24 84 Z" fill="#f5f5f4" stroke="#a8a29e" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="28" y="18" width="44" height="10" rx="5" fill="#fbbf24"/>
                ${kwEyes(40, 60, 56, 3.1, 5)}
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
        case "oil":
            return `
                <rect x="42" y="12" width="16" height="16" rx="4" fill="#d97706"/>
                <path d="M40 28 L60 28 L72 48 L72 82 C72 86 28 86 28 82 L28 48 Z" fill="#fde047" stroke="#ca8a04" stroke-width="3.5" stroke-linejoin="round"/>
                ${kwEyes(41, 59, 62, 3, 5)}
            `;
        case "honey":
            return `
                <rect x="28" y="16" width="44" height="12" rx="6" fill="#d97706"/>
                <path d="M24 28 L76 28 L80 76 C80 86 20 86 20 76 Z" fill="#fbbf24" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M24 34 Q36 46 46 34 Q58 48 76 34" fill="none" stroke="#fef08a" stroke-width="4" stroke-linecap="round"/>
                ${kwEyes(40, 60, 58, 3.1, 5)}
            `;
        case "peanutbutter":
            return `
                <rect x="26" y="16" width="48" height="12" rx="6" fill="#ef4444"/>
                <rect x="22" y="28" width="56" height="58" rx="16" fill="#d97706" stroke="#ffffff" stroke-width="3.5"/>
                <rect x="28" y="42" width="44" height="30" rx="8" fill="#fef3c7"/>
                ${kwEyes(40, 60, 56, 3, 5)}
            `;
        case "spices":
            return `
                <path d="M32 28 C32 16 68 16 68 28 Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2.5"/>
                <rect x="26" y="28" width="48" height="58" rx="14" fill="#fed7aa" stroke="#ffffff" stroke-width="3.5"/>
                <rect x="30" y="44" width="40" height="28" rx="8" fill="#ffffff"/>
                ${kwEyes(41, 59, 57, 2.9, 5)}
            `;
        case "sauce":
            return `
                <rect x="40" y="14" width="20" height="16" rx="5" fill="#fde047"/>
                <rect x="28" y="30" width="44" height="58" rx="14" fill="#fb7185" stroke="#ffffff" stroke-width="3.5"/>
                <rect x="34" y="44" width="32" height="30" rx="8" fill="#ffffff"/>
                ${kwEyes(42, 58, 57, 2.8, 4)}
            `;
        case "soup":
            return `
                <path d="M36 24 Q33 16 38 12 M50 22 Q47 14 52 10 M64 24 Q61 16 66 12" fill="none" stroke="#94a3b8" stroke-width="3.2" stroke-linecap="round"/>
                <rect x="20" y="34" width="60" height="50" rx="16" fill="#fb923c" stroke="#ffffff" stroke-width="3.5"/>
                <rect x="24" y="44" width="52" height="28" rx="8" fill="#fff7ed"/>
                ${kwEyes(40, 60, 56, 3, 5)}
            `;
        case "frozen":
            return `
                <rect x="18" y="20" width="64" height="64" rx="18" fill="#bae6fd" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M50 28 L50 42 M43 35 L57 35" stroke="#0284c7" stroke-width="3.5" stroke-linecap="round"/>
                ${kwEyes(39, 61, 58, 3.2, 5)}
            `;
        case "boba":
            return `
                <line x1="50" y1="28" x2="58" y2="8" stroke="#ec4899" stroke-width="6.5" stroke-linecap="round"/>
                <path d="M26 30 L74 30 L67 86 L33 86 Z" fill="#fed7aa" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="22" y="25" width="56" height="9" rx="4.5" fill="#f9a8d4"/>
                <circle cx="40" cy="76" r="4.5" fill="#451a03"/><circle cx="51" cy="78" r="4.5" fill="#451a03"/><circle cx="61" cy="75" r="4.5" fill="#451a03"/>
                ${kwEyes(41, 59, 54, 3, 5)}
            `;
        case "tea":
            return `
                <path d="M72 44 C86 44 86 68 72 68" fill="none" stroke="#16a34a" stroke-width="6"/>
                <rect x="20" y="34" width="54" height="50" rx="16" fill="#86efac" stroke="#ffffff" stroke-width="3.5"/>
                <ellipse cx="47" cy="36" rx="22" ry="6" fill="#15803d"/>
                ${kwEyes(37, 57, 58, 3.1, 5)}
            `;
        case "coffee":
            return `
                <path d="M72 44 C86 44 86 68 72 68" fill="none" stroke="#d97706" stroke-width="6"/>
                <rect x="20" y="34" width="54" height="50" rx="16" fill="#fed7aa" stroke="#ffffff" stroke-width="3.5"/>
                <ellipse cx="47" cy="36" rx="22" ry="6" fill="#92400e"/>
                ${kwEyes(37, 57, 58, 3.1, 5)}
            `;
        case "water":
            return `
                <rect x="40" y="10" width="20" height="10" rx="4" fill="#0284c7"/>
                <rect x="30" y="20" width="40" height="68" rx="14" fill="#bae6fd" stroke="#38bdf8" stroke-width="3.5"/>
                <rect x="32" y="42" width="36" height="26" fill="#ffffff" opacity="0.78"/>
                ${kwEyes(41, 59, 54, 3, 5)}
            `;
        case "juice":
            return `
                <line x1="56" y1="26" x2="66" y2="10" stroke="#22c55e" stroke-width="5" stroke-linecap="round"/>
                <rect x="26" y="26" width="48" height="60" rx="12" fill="#fb923c" stroke="#ffffff" stroke-width="3.5"/>
                <circle cx="50" cy="40" r="8" fill="#fde047"/>
                ${kwEyes(40, 60, 60, 3, 5)}
            `;
        case "soda":
            return `
                <rect x="26" y="18" width="48" height="68" rx="14" fill="#ef4444" stroke="#ffffff" stroke-width="3.5"/>
                <ellipse cx="50" cy="22" rx="20" ry="4" fill="#cbd5e1"/>
                <path d="M28 54 Q50 42 72 54" fill="none" stroke="#ffffff" stroke-width="5" opacity="0.8"/>
                ${kwEyes(40, 60, 60, 3, 5)}
            `;
        case "drink":
            return `
                <line x1="56" y1="30" x2="68" y2="10" stroke="#f472b6" stroke-width="5.5" stroke-linecap="round"/>
                <path d="M28 30 L72 30 L66 86 L34 86 Z" fill="#67e8f9" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="24" y="26" width="52" height="9" rx="4.5" fill="#ffffff"/>
                ${kwEyes(41, 59, 57, 3.1, 5)}
            `;
        case "chips":
            return `
                <path d="M22 18 L78 18 L74 84 L26 84 Z" fill="#f97316" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="22" y="16" width="56" height="10" rx="4" fill="#fde047"/>
                <ellipse cx="50" cy="54" rx="20" ry="16" fill="#fef3c7"/>
                ${kwEyes(41, 59, 54, 2.9, 4)}
            `;
        case "popcorn":
            return `
                <circle cx="34" cy="30" r="11" fill="#fffbeb" stroke="#fde047" stroke-width="2.5"/>
                <circle cx="50" cy="24" r="12" fill="#fef9c3" stroke="#fde047" stroke-width="2.5"/>
                <circle cx="66" cy="30" r="11" fill="#fffbeb" stroke="#fde047" stroke-width="2.5"/>
                <path d="M22 36 L78 36 L70 86 L30 86 Z" fill="#ef4444" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="42" y="38" width="16" height="46" fill="#ffffff" opacity="0.88"/>
                ${kwEyes(40, 60, 60, 3, 5)}
            `;
        case "chocolate":
            return `
                <rect x="22" y="16" width="56" height="68" rx="12" fill="#78350f" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M24 34 L76 34 M50 18 L50 48" stroke="#451a03" stroke-width="3"/>
                <path d="M20 48 L80 48 L78 84 L22 84 Z" fill="#ec4899" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
                ${kwEyes(40, 60, 64, 3, 5)}
            `;
        case "cake":
            return `
                <circle cx="50" cy="18" r="7" fill="#ef4444"/>
                <rect x="18" y="36" width="64" height="48" rx="14" fill="#fce7f3" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M18 46 Q30 58 40 46 Q50 58 60 46 Q70 58 82 46 L82 36 L18 36 Z" fill="#f472b6"/>
                ${kwEyes(40, 60, 66, 3, 5)}
            `;
        case "nuts":
            return `
                <path d="M50 16 C32 28 24 52 28 72 C32 84 44 88 50 88 C56 88 68 84 72 72 C76 52 68 28 50 16 Z" fill="#b45309" stroke="#ffffff" stroke-width="3.5"/>
                <path d="M26 42 C34 22 66 22 74 42 Z" fill="#78350f"/>
                ${kwEyes(41, 59, 60, 3, 5)}
            `;
        case "snack":
            return `
                <circle cx="50" cy="52" r="34" fill="#fbbf24" stroke="#d97706" stroke-width="3.5"/>
                <circle cx="32" cy="36" r="4" fill="#78350f"/><circle cx="68" cy="38" r="3.5" fill="#78350f"/>
                <circle cx="34" cy="70" r="3.5" fill="#78350f"/><circle cx="66" cy="68" r="4" fill="#78350f"/>
                ${kwEyes(40, 60, 52, 3.2, 5)}
            `;
        case "baby":
            return `
                <ellipse cx="50" cy="18" rx="7" ry="9" fill="#fde047"/>
                <rect x="34" y="24" width="32" height="10" rx="5" fill="#f472b6"/>
                <rect x="30" y="34" width="40" height="54" rx="14" fill="#ffffff" stroke="#f472b6" stroke-width="3.5"/>
                <rect x="33" y="54" width="34" height="30" rx="10" fill="#fef3c7"/>
                ${kwEyes(41, 59, 60, 3, 5)}
            `;
        case "puree":
            return `
                <rect x="42" y="10" width="16" height="12" rx="4" fill="#4ade80"/>
                <path d="M26 24 L74 24 L80 78 C80 86 20 86 20 78 Z" fill="#fb923c" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/>
                <rect x="30" y="42" width="40" height="28" rx="10" fill="#fff7ed"/>
                ${kwEyes(41, 59, 55, 2.9, 4)}
            `;
        case "babycare":
            return `
                <path d="M20 34 L80 34 L76 62 C72 80 58 86 50 86 C42 86 28 80 24 62 Z" fill="#fce7f3" stroke="#f472b6" stroke-width="3.5"/>
                <rect x="20" y="34" width="60" height="14" rx="5" fill="#f9a8d4"/>
                ${kwEyes(40, 60, 60, 3.1, 5)}
            `;
        case "laundry":
            return `
                <rect x="46" y="12" width="18" height="12" rx="4" fill="#f472b6"/>
                <path d="M26 24 L68 24 C78 24 80 36 80 52 L80 82 C80 86 22 86 22 82 L22 36 C22 28 24 24 26 24 Z" fill="#60a5fa" stroke="#ffffff" stroke-width="3.5"/>
                <rect x="64" y="36" width="8" height="20" rx="4" fill="#dbeafe"/>
                ${kwEyes(38, 56, 56, 3, 5)}
            `;
        case "paper":
            return `
                <rect x="20" y="28" width="56" height="54" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="3.5"/>
                <ellipse cx="48" cy="28" rx="28" ry="10" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="3"/>
                <ellipse cx="48" cy="28" rx="10" ry="3.5" fill="#94a3b8"/>
                ${kwEyes(39, 57, 56, 3.1, 5)}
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
            title="${escapeAttr(meta.label)}"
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
            <input type="hidden" name="${escapeAttr(inputName)}" class="product-icon-input" value="${escapeAttr(activeId)}">
            <input
                type="search"
                class="product-icon-search app-input w-full px-3 py-1.5 rounded-full text-xs"
                placeholder="Search ${KAWAII_PRODUCT_ICONS.length} kawaii icons (e.g., potato, egg, boba, soap)..."
                autocomplete="off"
            >
            <div class="grid grid-cols-5 sm:grid-cols-6 gap-1.5 max-h-44 overflow-y-auto custom-scroll p-1">
                ${KAWAII_PRODUCT_ICONS.map((p) => {
                    const searchHay = `${p.id} ${p.label} ${(p.keywords || []).join(" ")}`.toLowerCase();
                    return `
                        <button
                            type="button"
                            data-product-icon-pick="${escapeAttr(p.id)}"
                            data-icon-search="${escapeAttr(searchHay)}"
                            class="product-icon-choice ${p.id === activeId ? "selected" : ""}"
                            title="${escapeAttr(p.label)}"
                        >
                            ${renderProductIcon(p.id, { size: "sm" })}
                            <span class="text-[9px] font-bold truncate w-full text-center">${escapeAttr(p.label)}</span>
                        </button>
                    `;
                }).join("")}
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

    searchInput?.addEventListener("input", () => {
        const q = String(searchInput.value || "").trim().toLowerCase();
        buttons.forEach((btn) => {
            const hay = btn.dataset.iconSearch || "";
            btn.classList.toggle("hidden", Boolean(q) && !hay.includes(q));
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
