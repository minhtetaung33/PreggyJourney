// ============================================================================
// LumaLife — Live-Animated Chibi / Kawaii Character Avatars (16 Characters)
// Sparkly Blinking Eyes • Rosy Blush • Hair/Ribbon Motion • Family & Pet Cast
// ============================================================================

let svgUidCounter = 0;

export const ANIMATED_AVATARS = [
    { id: "chibi-dad",       name: "Dad (Cozy)",        bg: "linear-gradient(135deg, #bae6fd 0%, #818cf8 100%)", ring: "#dbeafe" },
    { id: "chibi-mom",       name: "Mom (Sweet)",       bg: "linear-gradient(135deg, #fbcfe8 0%, #f9a8d4 100%)", ring: "#fce7f3" },
    { id: "chibi-girl",      name: "Girl (Ribbon)",     bg: "linear-gradient(135deg, #f5d0fe 0%, #c084fc 100%)", ring: "#fae8ff" },
    { id: "chibi-boy",       name: "Boy (Sunny)",       bg: "linear-gradient(135deg, #a7f3d0 0%, #38bdf8 100%)", ring: "#d1fae5" },
    { id: "chibi-baby",      name: "Baby (Mochi)",      bg: "linear-gradient(135deg, #fef08a 0%, #fbcfe8 100%)", ring: "#fef9c3" },
    { id: "chibi-toddler",   name: "Toddler (Peach)",   bg: "linear-gradient(135deg, #fed7aa 0%, #fb7185 100%)", ring: "#ffedd5" },
    { id: "chibi-teen-girl", name: "Luna (Headphones)", bg: "linear-gradient(135deg, #e9d5ff 0%, #f472b6 100%)", ring: "#f3e8ff" },
    { id: "chibi-teen-boy",  name: "Leo (Beanie)",      bg: "linear-gradient(135deg, #fde68a 0%, #fb923c 100%)", ring: "#fef3c7" },
    { id: "chibi-grandma",   name: "Grandma (Pearl)",   bg: "linear-gradient(135deg, #ddd6fe 0%, #f9a8d4 100%)", ring: "#ede9fe" },
    { id: "chibi-grandpa",   name: "Grandpa (Warm)",    bg: "linear-gradient(135deg, #bbf7d0 0%, #6ee7b7 100%)", ring: "#dcfce7" },
    { id: "chibi-blossom",   name: "Sakura (Blossom)",  bg: "linear-gradient(135deg, #ffe4e6 0%, #f472b6 100%)", ring: "#ffe4e6" },
    { id: "chibi-star",      name: "Nova (Starry)",     bg: "linear-gradient(135deg, #c7d2fe 0%, #8b5cf6 100%)", ring: "#e0e7ff" },
    { id: "chibi-chef",      name: "Chef (Boba)",       bg: "linear-gradient(135deg, #fef3c7 0%, #fb923c 100%)", ring: "#fef9c3" },
    { id: "chibi-artist",    name: "Artist (Beret)",    bg: "linear-gradient(135deg, #a5f3fc 0%, #a78bfa 100%)", ring: "#cffafe" },
    { id: "chibi-puppy",     name: "Puppy (Goldie)",    bg: "linear-gradient(135deg, #fef08a 0%, #f59e0b 100%)", ring: "#fef3c7" },
    { id: "chibi-kitty",     name: "Kitty (Mimi)",      bg: "linear-gradient(135deg, #fed7aa 0%, #f472b6 100%)", ring: "#ffedd5" }
];

// Automatic upgrade map for previous animal IDs and legacy emojis
const LEGACY_AVATAR_MAP = {
    // Previous SVG animal IDs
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

    // Legacy emojis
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

export function getAvatarMeta(rawAvatar) {
    const id = resolveAvatarId(rawAvatar);
    return AVATAR_BY_ID.get(id) || ANIMATED_AVATARS[0];
}

function escapeAttr(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

// ============================================================================
// SHARED CHIBI / KAWAII HUMAN FACE & SPARKLE BUILDERS
// ============================================================================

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
        <!-- Cute Chibi Ears -->
        <circle cx="22.5" cy="55" r="5.2" fill="${skinShadow}"/>
        <circle cx="23.2" cy="55" r="2.8" fill="#fca5a5" opacity="0.45"/>
        <circle cx="77.5" cy="55" r="5.2" fill="${skinShadow}"/>
        <circle cx="76.8" cy="55" r="2.8" fill="#fca5a5" opacity="0.45"/>

        <!-- Round Soft Chibi Head -->
        <ellipse cx="50" cy="53" rx="28" ry="25.5" fill="url(#${gSkin})"/>

        <!-- Big Sparkly Kawaii Eyes -->
        <g class="av-eyes">
            <!-- Left Eye -->
            <ellipse cx="38" cy="54.5" rx="5.4" ry="6.4" fill="${eyeColor}"/>
            <ellipse cx="38" cy="57.4" rx="3.4" ry="2" fill="${eyeGlow}" opacity="0.65"/>
            <circle cx="39.8" cy="52" r="2.1" fill="#ffffff"/>
            <circle cx="36.2" cy="56.5" r="1.1" fill="#ffffff"/>
            <path d="M32 50 Q38 47 44 50" fill="none" stroke="#1e1b4b" stroke-width="1.6" stroke-linecap="round"/>

            <!-- Right Eye -->
            <ellipse cx="62" cy="54.5" rx="5.4" ry="6.4" fill="${eyeColor}"/>
            <ellipse cx="62" cy="57.4" rx="3.4" ry="2" fill="${eyeGlow}" opacity="0.65"/>
            <circle cx="63.8" cy="52" r="2.1" fill="#ffffff"/>
            <circle cx="60.2" cy="56.5" r="1.1" fill="#ffffff"/>
            <path d="M56 50 Q62 47 68 50" fill="none" stroke="#1e1b4b" stroke-width="1.6" stroke-linecap="round"/>
        </g>

        <!-- Rosy Kawaii Blush -->
        <ellipse cx="29.5" cy="61.5" rx="5.8" ry="3.2" fill="#fb7185" opacity="0.52"/>
        <circle cx="28" cy="60.8" r="1" fill="#ffffff" opacity="0.7"/>
        <ellipse cx="70.5" cy="61.5" rx="5.8" ry="3.2" fill="#fb7185" opacity="0.52"/>
        <circle cx="69" cy="60.8" r="1" fill="#ffffff" opacity="0.7"/>

        <!-- Tiny Cute Nose -->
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

// ============================================================================
// 16 CHIBI / KAWAII CHARACTER RENDERERS
// ============================================================================

function buildCharacterSvg(id, uid) {
    switch (id) {
        case "chibi-dad":
            return `
                <g class="av-bob">
                    <!-- Fluffy Back Hair -->
                    <ellipse cx="50" cy="40" rx="31" ry="26" fill="#3b2314"/>
                    ${renderChibiShirt("#3b82f6", "#e0f2fe")}
                    ${renderChibiFace({ skin: "#ffe2cc", skinShadow: "#f3c19e", eyeColor: "#2e1a12", eyeGlow: "#60a5fa", mouth: "open", uid })}
                    <!-- Wavy Cozy Front Bangs -->
                    <path d="M20 48 C19 25 36 16 52 17 C69 18 81 28 80 48 C74 37 65 33 56 38 C53 31 44 31 39 39 C33 34 25 38 20 48 Z" fill="#4a2c1a"/>
                    <path d="M35 25 Q50 20 65 26" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="3" stroke-linecap="round"/>
                </g>
                ${renderSparkleCorner("#fef08a")}
            `;

        case "chibi-mom":
            return `
                <g class="av-bob">
                    <!-- Long Flowing Chestnut Back Hair + Cute Side Bun -->
                    <g class="av-ears">
                        <circle cx="72" cy="24" r="11" fill="#6d3b27"/>
                    </g>
                    <path d="M18 52 C16 24 34 16 50 16 C66 16 84 24 82 52 L85 84 C74 88 26 88 15 84 Z" fill="#6d3b27"/>
                    ${renderChibiShirt("#fb7185", "#fff1f2")}
                    ${renderChibiFace({ skin: "#ffe7d6", skinShadow: "#f7c7b0", eyeColor: "#3b2314", eyeGlow: "#f472b6", mouth: "open", uid })}
                    <!-- Soft Curtain Bangs -->
                    <path d="M21 48 C22 25 36 18 50 18 C64 18 78 25 79 48 C71 38 62 32 52 35 C44 30 31 37 21 48 Z" fill="#7c442d"/>
                    <!-- Pastel Pink Headband -->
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
                    <!-- Bouncy Twin-Tails with Pink Ribbons -->
                    <g class="av-ears">
                        <ellipse cx="15" cy="54" rx="10" ry="18" fill="#31203d" transform="rotate(14 15 54)"/>
                        <ellipse cx="85" cy="54" rx="10" ry="18" fill="#31203d" transform="rotate(-14 85 54)"/>
                        <circle cx="22" cy="36" r="5" fill="#f472b6"/>
                        <circle cx="78" cy="36" r="5" fill="#f472b6"/>
                    </g>
                    <ellipse cx="50" cy="42" rx="30" ry="25" fill="#3b264a"/>
                    ${renderChibiShirt("#a855f7", "#fae8ff")}
                    ${renderChibiFace({ skin: "#ffeadc", skinShadow: "#f7cbb4", eyeColor: "#2e1065", eyeGlow: "#e879f9", mouth: "open", uid })}
                    <!-- Blunt Kawaii Bangs -->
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
                    <!-- Playful Spiky Chibi Hair -->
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
                    <!-- Cute Little Baby Curl -->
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
                    <!-- Cute Peach Blossom Hair Clip -->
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
                    <!-- Dreamy Pastel Lilac-Pink Hair -->
                    <path d="M16 54 C15 24 32 15 50 15 C68 15 85 24 84 54 L87 88 L13 88 Z" fill="#c084fc"/>
                    ${renderChibiShirt("#6366f1", "#e0e7ff")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f5c8b6", eyeColor: "#4c1d95", eyeGlow: "#f472b6", mouth: "cat", uid })}
                    <path d="M20 48 C22 25 35 18 50 18 C65 18 78 25 80 48 C70 37 61 34 54 42 L48 34 C38 36 29 40 20 48 Z" fill="#d8b4fe"/>
                    <!-- Kawaii Kitty-Ear Headphones -->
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
                    <!-- Tousled Hair Under Cozy Beanie -->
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
                    <!-- Silver-White Bun -->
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
                    <!-- Sakura Pink Bob Hair -->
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
                    <!-- Midnight Starry Hair -->
                    <ellipse cx="50" cy="43" rx="31" ry="26" fill="#312e81"/>
                    ${renderChibiShirt("#7c3aed", "#ede9fe")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f4c9b4", eyeColor: "#1e1b4b", eyeGlow: "#fde047", mouth: "happy", uid })}
                    <path d="M20 48 C21 24 35 16 50 16 C65 16 79 24 80 48 C70 38 61 35 52 41 L46 34 C37 37 28 40 20 48 Z" fill="#4338ca"/>
                    <!-- Golden Star Hairpins -->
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
                    <!-- Puffy Kawaii Chef Hat -->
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
                    <!-- Wavy Honey-Blonde Hair -->
                    <path d="M18 54 C17 25 33 17 50 17 C67 17 83 25 82 54 L84 82 L16 82 Z" fill="#f59e0b"/>
                    ${renderChibiShirt("#0ea5e9", "#e0f2fe")}
                    ${renderChibiFace({ skin: "#ffece0", skinShadow: "#f7cab4", eyeColor: "#1e3a8a", eyeGlow: "#38bdf8", mouth: "happy", uid })}
                    <path d="M21 48 C23 26 36 19 50 19 C64 19 77 26 79 48 C68 37 58 34 50 39 C42 34 32 37 21 48 Z" fill="#fbbf24"/>
                    <!-- Pastel Mint Beret -->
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
                    <!-- Floppy Chibi Puppy Ears -->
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
                    <!-- Cute Wiggling Cat Ears + Pink Bow -->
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

/**
 * Renders a live-animated Chibi / Kawaii Character avatar (or custom portrait if photoUrl is set).
 * Sizes: 'xs' (24px) | 'sm' (32px) | 'md' (44px) | 'lg' (56px) | 'xl' (72px)
 */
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