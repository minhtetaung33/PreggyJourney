// ============================================================================
// LumaLife — Cute Live-Animated SVG Character Avatars (Zero Emojis)
// 16 Expressive Characters • Blinking Eyes • Wiggling Ears • 3D Gloss Shading
// ============================================================================

let svgUidCounter = 0;

export const ANIMATED_AVATARS = [
    { id: "mochi-bear",     name: "Mochi Bear",     bg: "linear-gradient(135deg, #fde68a 0%, #fb923c 100%)", ring: "#fed7aa" },
    { id: "cloud-bunny",    name: "Cloud Bunny",    bg: "linear-gradient(135deg, #fbcfe8 0%, #c084fc 100%)", ring: "#f5d0fe" },
    { id: "boba-cat",       name: "Boba Kitty",     bg: "linear-gradient(135deg, #fed7aa 0%, #f472b6 100%)", ring: "#fbcfe8" },
    { id: "sunny-shiba",    name: "Sunny Shiba",    bg: "linear-gradient(135deg, #fef08a 0%, #f59e0b 100%)", ring: "#fde68a" },
    { id: "matcha-frog",    name: "Matcha Froggy",  bg: "linear-gradient(135deg, #a7f3d0 0%, #34d399 100%)", ring: "#d1fae5" },
    { id: "star-fox",       name: "Starry Fox",     bg: "linear-gradient(135deg, #fdba74 0%, #f43f5e 100%)", ring: "#fecdd3" },
    { id: "bamboo-panda",   name: "Bamboo Panda",   bg: "linear-gradient(135deg, #bae6fd 0%, #6ee7b7 100%)", ring: "#e0f2fe" },
    { id: "pebble-penguin", name: "Pebble Penguin", bg: "linear-gradient(135deg, #bae6fd 0%, #6366f1 100%)", ring: "#dbeafe" },
    { id: "berry-koala",    name: "Berry Koala",    bg: "linear-gradient(135deg, #ddd6fe 0%, #818cf8 100%)", ring: "#ede9fe" },
    { id: "dream-unicorn",  name: "Dream Unicorn",  bg: "linear-gradient(135deg, #f5d0fe 0%, #67e8f9 100%)", ring: "#fae8ff" },
    { id: "sprout-chick",   name: "Sunny Chick",    bg: "linear-gradient(135deg, #fef9c3 0%, #facc15 100%)", ring: "#fef08a" },
    { id: "cosmic-owl",     name: "Cozy Owl",       bg: "linear-gradient(135deg, #c7d2fe 0%, #8b5cf6 100%)", ring: "#e0e7ff" },
    { id: "peach-hamster",  name: "Peach Hammy",    bg: "linear-gradient(135deg, #ffedd5 0%, #fb7185 100%)", ring: "#fed7aa" },
    { id: "coral-octo",     name: "Coral Octo",     bg: "linear-gradient(135deg, #fecdd3 0%, #38bdf8 100%)", ring: "#ffe4e6" },
    { id: "honey-bee",      name: "Honey Bee",      bg: "linear-gradient(135deg, #fef08a 0%, #fb923c 100%)", ring: "#fef9c3" },
    { id: "luma-sprite",    name: "Luma Star",      bg: "linear-gradient(135deg, #c4b5fd 0%, #ec4899 100%)", ring: "#f3e8ff" }
];

// Backward-compatible mapping from legacy emojis to adorable animated character IDs
const LEGACY_EMOJI_MAP = {
    "🐻": "mochi-bear",
    "🧸": "mochi-bear",
    "🐰": "cloud-bunny",
    "🐱": "boba-cat",
    "🐶": "sunny-shiba",
    "🐸": "matcha-frog",
    "🦊": "star-fox",
    "🐼": "bamboo-panda",
    "🐦": "pebble-penguin",
    "🐨": "berry-koala",
    "🦄": "dream-unicorn",
    "🐣": "sprout-chick",
    "👶": "sprout-chick",
    "👵": "cosmic-owl",
    "👴": "cosmic-owl",
    "🐹": "peach-hamster",
    "🐙": "coral-octo",
    "🐝": "honey-bee",
    "🦁": "sunny-shiba",
    "🦋": "dream-unicorn",
    "🐢": "matcha-frog",
    "👩": "cloud-bunny",
    "👨": "mochi-bear",
    "🧑": "star-fox",
    "👧": "boba-cat",
    "👦": "pebble-penguin",
    "🤰": "luma-sprite",
    "😊": "luma-sprite",
    "🥰": "cloud-bunny",
    "🌸": "cloud-bunny",
    "🍓": "peach-hamster",
    "🌈": "dream-unicorn",
    "☁️": "luma-sprite",
    "👤": "mochi-bear"
};

const AVATAR_BY_ID = new Map(ANIMATED_AVATARS.map((a) => [a.id, a]));

/**
 * Resolves any saved avatar value (character ID or legacy emoji) into a valid animated avatar ID.
 */
export function resolveAvatarId(rawAvatar) {
    if (!rawAvatar) return "mochi-bear";
    if (AVATAR_BY_ID.has(rawAvatar)) return rawAvatar;
    if (LEGACY_EMOJI_MAP[rawAvatar]) return LEGACY_EMOJI_MAP[rawAvatar];
    return "mochi-bear";
}

/**
 * Returns metadata (id, name, bg, ring) for a given avatar ID or legacy emoji.
 */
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

/**
 * Builds the inner cute animated SVG character artwork for a given avatar ID.
 */
function buildCharacterSvg(id, uid) {
    const gBody = `avBody_${uid}`;
    const gHi = `avHi_${uid}`;
    const gAcc = `avAcc_${uid}`;

    // Shared expressive blinking eyes & rosy cheeks
    const kawaiiEyes = (y = 55, eyeSep = 15, mouthPath = "M45 63 Q50 69 55 63", cheekColor = "#fb7185") => `
        <g class="av-eyes">
            <ellipse cx="${50 - eyeSep}" cy="${y}" rx="4.8" ry="5.6" fill="#1e1b4b"/>
            <ellipse cx="${50 + eyeSep}" cy="${y}" rx="4.8" ry="5.6" fill="#1e1b4b"/>
            <circle cx="${50 - eyeSep + 1.6}" cy="${y - 1.8}" r="1.8" fill="#ffffff"/>
            <circle cx="${50 + eyeSep + 1.6}" cy="${y - 1.8}" r="1.8" fill="#ffffff"/>
            <circle cx="${50 - eyeSep - 1.4}" cy="${y + 1.8}" r="0.9" fill="#e0e7ff"/>
            <circle cx="${50 + eyeSep - 1.4}" cy="${y + 1.8}" r="0.9" fill="#e0e7ff"/>
        </g>
        <ellipse cx="${50 - eyeSep - 8}" cy="${y + 7}" rx="5.5" ry="3.2" fill="${cheekColor}" opacity="0.58"/>
        <ellipse cx="${50 + eyeSep + 8}" cy="${y + 7}" rx="5.5" ry="3.2" fill="${cheekColor}" opacity="0.58"/>
        <path d="${mouthPath}" fill="none" stroke="#1e1b4b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    `;

    const glossHighlight = `<ellipse cx="38" cy="36" rx="14" ry="6" fill="rgba(255,255,255,0.48)" transform="rotate(-18 38 36)"/>`;
    const floatingSparkle = `
        <g class="av-sparkle">
            <path d="M84 18 L86 12 L88 18 L94 20 L88 22 L86 28 L84 22 L78 20 Z" fill="#fef08a"/>
        </g>
    `;

    switch (id) {
        case "mochi-bear":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="30%" r="72%">
                        <stop offset="0%" stop-color="#fde68a"/>
                        <stop offset="55%" stop-color="#d99b66"/>
                        <stop offset="100%" stop-color="#b4693a"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <circle cx="26" cy="29" r="13" fill="#c07a49"/>
                        <circle cx="26" cy="29" r="7.5" fill="#fde68a"/>
                        <circle cx="74" cy="29" r="13" fill="#c07a49"/>
                        <circle cx="74" cy="29" r="7.5" fill="#fde68a"/>
                    </g>
                    <ellipse cx="50" cy="57" rx="34" ry="31" fill="url(#${gBody})"/>
                    ${glossHighlight}
                    <ellipse cx="50" cy="64" rx="14" ry="10.5" fill="#fff7ed"/>
                    <ellipse cx="50" cy="59.5" rx="4.2" ry="3" fill="#431407"/>
                    ${kawaiiEyes(53, 14, "M45 64 Q50 68.5 55 64", "#fb7185")}
                </g>
                ${floatingSparkle}
            `;

        case "cloud-bunny":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="65%" stop-color="#fdf2f8"/>
                        <stop offset="100%" stop-color="#fbcfe8"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <ellipse cx="35" cy="22" rx="9" ry="20" fill="#fff5f8" transform="rotate(-10 35 22)"/>
                        <ellipse cx="35" cy="23" rx="4.8" ry="13" fill="#f9a8d4" transform="rotate(-10 35 23)"/>
                        <ellipse cx="65" cy="22" rx="9" ry="20" fill="#fff5f8" transform="rotate(10 65 22)"/>
                        <ellipse cx="65" cy="23" rx="4.8" ry="13" fill="#f9a8d4" transform="rotate(10 65 23)"/>
                    </g>
                    <ellipse cx="50" cy="61" rx="32" ry="27" fill="url(#${gBody})"/>
                    ${glossHighlight}
                    <ellipse cx="50" cy="61" rx="3.4" ry="2.4" fill="#f472b6"/>
                    ${kawaiiEyes(57, 13, "M44 65 Q47 68.5 50 65 Q53 68.5 56 65", "#f472b6")}
                </g>
                ${floatingSparkle}
            `;

        case "boba-cat":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#fff7ed"/>
                        <stop offset="55%" stop-color="#fed7aa"/>
                        <stop offset="100%" stop-color="#fb923c"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <polygon points="21,46 27,18 46,35" fill="#fb923c"/>
                        <polygon points="26,41 30,25 41,36" fill="#fbcfe8"/>
                        <polygon points="79,46 73,18 54,35" fill="#fb923c"/>
                        <polygon points="74,41 70,25 59,36" fill="#fbcfe8"/>
                    </g>
                    <ellipse cx="50" cy="59" rx="33" ry="29" fill="url(#${gBody})"/>
                    <!-- Cute forehead tabby stripes -->
                    <path d="M44 31 L44 39 M50 30 L50 40 M56 31 L56 39" stroke="#ea580c" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
                    ${glossHighlight}
                    <!-- Whiskers -->
                    <path d="M16 58 L26 60 M16 64 L26 63 M84 58 L74 60 M84 64 L74 63" stroke="#9a3412" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
                    <polygon points="47,59 53,59 50,62.5" fill="#fb7185"/>
                    ${kawaiiEyes(55, 14, "M44 64 Q47 68 50 64 Q53 68 56 64", "#fb7185")}
                </g>
                ${floatingSparkle}
            `;

        case "sunny-shiba":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="30%" r="72%">
                        <stop offset="0%" stop-color="#fde68a"/>
                        <stop offset="55%" stop-color="#f59e0b"/>
                        <stop offset="100%" stop-color="#d97706"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <polygon points="20,45 25,18 44,35" fill="#d97706"/>
                        <polygon points="25,40 28,25 39,36" fill="#fef3c7"/>
                        <polygon points="80,45 75,18 56,35" fill="#d97706"/>
                        <polygon points="75,40 72,25 61,36" fill="#fef3c7"/>
                    </g>
                    <ellipse cx="50" cy="59" rx="34" ry="29" fill="url(#${gBody})"/>
                    <!-- Cream Shiba cheeks & brows -->
                    <path d="M22 65 Q35 54 50 60 Q65 54 78 65 Q74 88 50 88 Q26 88 22 65 Z" fill="#fffbeb"/>
                    <ellipse cx="37" cy="45" rx="4" ry="2.2" fill="#fffbeb"/>
                    <ellipse cx="63" cy="45" rx="4" ry="2.2" fill="#fffbeb"/>
                    ${glossHighlight}
                    <ellipse cx="50" cy="60" rx="4.2" ry="3" fill="#1e1b4b"/>
                    ${kawaiiEyes(54, 14, "M44 65 Q47 69 50 65 Q53 69 56 65", "#fb7185")}
                </g>
                ${floatingSparkle}
            `;

        case "matcha-frog":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="30%" r="72%">
                        <stop offset="0%" stop-color="#bbf7d0"/>
                        <stop offset="60%" stop-color="#4ade80"/>
                        <stop offset="100%" stop-color="#16a34a"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <!-- Tiny bouncing leaf sprout -->
                    <g class="av-acc">
                        <path d="M50 32 Q50 22 57 18" fill="none" stroke="#15803d" stroke-width="2.5" stroke-linecap="round"/>
                        <ellipse cx="60" cy="18" rx="6" ry="3.5" fill="#86efac" transform="rotate(-24 60 18)"/>
                    </g>
                    <circle cx="31" cy="39" r="13.5" fill="url(#${gBody})"/>
                    <circle cx="69" cy="39" r="13.5" fill="url(#${gBody})"/>
                    <ellipse cx="50" cy="62" rx="35" ry="26" fill="url(#${gBody})"/>
                    <ellipse cx="50" cy="73" rx="22" ry="12" fill="#ecfdf5" opacity="0.88"/>
                    ${glossHighlight}
                    <g class="av-eyes">
                        <circle cx="31" cy="40" r="6.8" fill="#ffffff"/>
                        <circle cx="69" cy="40" r="6.8" fill="#ffffff"/>
                        <circle cx="31.5" cy="40" r="4.2" fill="#1e1b4b"/>
                        <circle cx="68.5" cy="40" r="4.2" fill="#1e1b4b"/>
                        <circle cx="33" cy="38.2" r="1.6" fill="#ffffff"/>
                        <circle cx="70" cy="38.2" r="1.6" fill="#ffffff"/>
                    </g>
                    <ellipse cx="26" cy="60" rx="6" ry="3.5" fill="#fb7185" opacity="0.58"/>
                    <ellipse cx="74" cy="60" rx="6" ry="3.5" fill="#fb7185" opacity="0.58"/>
                    <path d="M40 60 Q50 68 60 60" fill="none" stroke="#14532d" stroke-width="2.8" stroke-linecap="round"/>
                </g>
                ${floatingSparkle}
            `;

        case "star-fox":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#fdba74"/>
                        <stop offset="55%" stop-color="#f97316"/>
                        <stop offset="100%" stop-color="#e11d48"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <polygon points="18,48 24,14 45,35" fill="#ea580c"/>
                        <polygon points="24,42 27,22 39,35" fill="#fff7ed"/>
                        <polygon points="82,48 76,14 55,35" fill="#ea580c"/>
                        <polygon points="76,42 73,22 61,35" fill="#fff7ed"/>
                    </g>
                    <ellipse cx="50" cy="59" rx="34" ry="28" fill="url(#${gBody})"/>
                    <path d="M17 62 Q34 55 50 74 Q66 55 83 62 Q75 88 50 88 Q25 88 17 62 Z" fill="#fff7ed"/>
                    ${glossHighlight}
                    <polygon points="46.5,61 53.5,61 50,65" fill="#1e1b4b"/>
                    ${kawaiiEyes(55, 14, "M45 67 Q50 71 55 67", "#fb7185")}
                </g>
                ${floatingSparkle}
            `;

        case "bamboo-panda":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="70%" stop-color="#f8fafc"/>
                        <stop offset="100%" stop-color="#e2e8f0"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <circle cx="25" cy="29" r="12.5" fill="#1e293b"/>
                        <circle cx="75" cy="29" r="12.5" fill="#1e293b"/>
                    </g>
                    <ellipse cx="50" cy="58" rx="34" ry="30" fill="url(#${gBody})"/>
                    <ellipse cx="35" cy="55" rx="10" ry="8.5" fill="#1e293b" transform="rotate(-16 35 55)"/>
                    <ellipse cx="65" cy="55" rx="10" ry="8.5" fill="#1e293b" transform="rotate(16 65 55)"/>
                    ${glossHighlight}
                    <g class="av-eyes">
                        <circle cx="36" cy="54" r="3.4" fill="#ffffff"/>
                        <circle cx="64" cy="54" r="3.4" fill="#ffffff"/>
                        <circle cx="36.5" cy="54" r="1.7" fill="#0f172a"/>
                        <circle cx="63.5" cy="54" r="1.7" fill="#0f172a"/>
                    </g>
                    <ellipse cx="50" cy="62" rx="4" ry="2.8" fill="#1e293b"/>
                    <ellipse cx="26" cy="64" rx="5.5" ry="3" fill="#f472b6" opacity="0.58"/>
                    <ellipse cx="74" cy="64" rx="5.5" ry="3" fill="#f472b6" opacity="0.58"/>
                    <path d="M44 66 Q47 70 50 66 Q53 70 56 66" fill="none" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round"/>
                </g>
                ${floatingSparkle}
            `;

        case "pebble-penguin":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#93c5fd"/>
                        <stop offset="60%" stop-color="#3b82f6"/>
                        <stop offset="100%" stop-color="#1d4ed8"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <ellipse cx="50" cy="56" rx="33" ry="33" fill="url(#${gBody})"/>
                    <path d="M24 58 C24 40 40 38 50 47 C60 38 76 40 76 58 C76 78 64 87 50 87 C36 87 24 78 24 58 Z" fill="#ffffff"/>
                    ${glossHighlight}
                    <!-- Cozy pastel scarf -->
                    <path d="M24 77 Q50 86 76 77 Q74 87 50 90 Q26 87 24 77 Z" fill="#fb7185"/>
                    <polygon points="45,58 55,58 50,64.5" fill="#fb923c"/>
                    ${kawaiiEyes(54, 13, "M47 65 Q50 67.5 53 65", "#f472b6")}
                </g>
                ${floatingSparkle}
            `;

        case "berry-koala":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ede9fe"/>
                        <stop offset="60%" stop-color="#a5b4fc"/>
                        <stop offset="100%" stop-color="#6366f1"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <circle cx="20" cy="46" r="15" fill="#818cf8"/>
                        <circle cx="20" cy="46" r="9" fill="#fdf2f8"/>
                        <circle cx="80" cy="46" r="15" fill="#818cf8"/>
                        <circle cx="80" cy="46" r="9" fill="#fdf2f8"/>
                    </g>
                    <ellipse cx="50" cy="57" rx="31" ry="29" fill="url(#${gBody})"/>
                    ${glossHighlight}
                    <ellipse cx="50" cy="58" rx="6" ry="8.5" fill="#312e81"/>
                    <ellipse cx="48.5" cy="55" rx="1.8" ry="2.5" fill="rgba(255,255,255,0.45)"/>
                    ${kawaiiEyes(53, 15, "M45 69 Q50 73 55 69", "#f472b6")}
                </g>
                ${floatingSparkle}
            `;

        case "dream-unicorn":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="70%" stop-color="#fae8ff"/>
                        <stop offset="100%" stop-color="#e9d5ff"/>
                    </radialGradient>
                    <linearGradient id="${gAcc}" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#fef08a"/>
                        <stop offset="100%" stop-color="#f59e0b"/>
                    </linearGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <polygon points="24,44 28,22 42,36" fill="#f5d0fe"/>
                        <polygon points="76,44 72,22 58,36" fill="#f5d0fe"/>
                    </g>
                    <!-- Golden Unicorn Horn -->
                    <g class="av-acc">
                        <polygon points="44,33 50,10 56,33" fill="url(#${gAcc})"/>
                    </g>
                    <ellipse cx="50" cy="60" rx="32" ry="28" fill="url(#${gBody})"/>
                    <!-- Pastel Rainbow Tuft -->
                    <path d="M35 35 Q45 25 56 35" fill="#f472b6" opacity="0.85"/>
                    <path d="M46 35 Q56 26 66 36" fill="#67e8f9" opacity="0.85"/>
                    ${glossHighlight}
                    ${kawaiiEyes(57, 13, "M45 66 Q50 71 55 66", "#f472b6")}
                </g>
                ${floatingSparkle}
            `;

        case "sprout-chick":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#fef9c3"/>
                        <stop offset="60%" stop-color="#fde047"/>
                        <stop offset="100%" stop-color="#f59e0b"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-acc">
                        <ellipse cx="47" cy="24" rx="4.5" ry="9" fill="#fde047" transform="rotate(-14 47 24)"/>
                        <ellipse cx="54" cy="25" rx="4" ry="8" fill="#facc15" transform="rotate(16 54 25)"/>
                    </g>
                    <!-- Tiny flapping wings -->
                    <g class="av-ears">
                        <ellipse cx="18" cy="62" rx="7" ry="11" fill="#facc15" transform="rotate(20 18 62)"/>
                        <ellipse cx="82" cy="62" rx="7" ry="11" fill="#facc15" transform="rotate(-20 82 62)"/>
                    </g>
                    <circle cx="50" cy="58" r="32" fill="url(#${gBody})"/>
                    ${glossHighlight}
                    <polygon points="45,59 55,59 50,65.5" fill="#f97316"/>
                    ${kawaiiEyes(53, 13, "M46 66 Q50 69 54 66", "#fb7185")}
                </g>
                ${floatingSparkle}
            `;

        case "cosmic-owl":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ddd6fe"/>
                        <stop offset="60%" stop-color="#8b5cf6"/>
                        <stop offset="100%" stop-color="#5b21b6"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <polygon points="22,38 25,20 40,32" fill="#7c3aed"/>
                        <polygon points="78,38 75,20 60,32" fill="#7c3aed"/>
                    </g>
                    <ellipse cx="50" cy="58" rx="33" ry="31" fill="url(#${gBody})"/>
                    <circle cx="37" cy="54" r="13.5" fill="#fffbeb"/>
                    <circle cx="63" cy="54" r="13.5" fill="#fffbeb"/>
                    ${glossHighlight}
                    <!-- Cute round glasses bridge -->
                    <circle cx="37" cy="54" r="12" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
                    <circle cx="63" cy="54" r="12" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
                    <line x1="49" y1="54" x2="51" y2="54" stroke="#f59e0b" stroke-width="2.4"/>
                    <polygon points="46,61 54,61 50,68" fill="#fb923c"/>
                    <g class="av-eyes">
                        <circle cx="37" cy="54" r="4.8" fill="#1e1b4b"/>
                        <circle cx="63" cy="54" r="4.8" fill="#1e1b4b"/>
                        <circle cx="38.5" cy="52" r="1.8" fill="#ffffff"/>
                        <circle cx="64.5" cy="52" r="1.8" fill="#ffffff"/>
                    </g>
                </g>
                ${floatingSparkle}
            `;

        case "peach-hamster":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#fff7ed"/>
                        <stop offset="55%" stop-color="#fdba74"/>
                        <stop offset="100%" stop-color="#fb7185"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <g class="av-ears">
                        <circle cx="26" cy="33" r="10.5" fill="#fb923c"/>
                        <circle cx="26" cy="33" r="6" fill="#fecdd3"/>
                        <circle cx="74" cy="33" r="10.5" fill="#fb923c"/>
                        <circle cx="74" cy="33" r="6" fill="#fecdd3"/>
                    </g>
                    <!-- Extra chubby cheeks -->
                    <ellipse cx="50" cy="60" rx="36" ry="29" fill="url(#${gBody})"/>
                    <ellipse cx="50" cy="69" rx="23" ry="16" fill="#fff7ed" opacity="0.9"/>
                    ${glossHighlight}
                    <ellipse cx="50" cy="59" rx="3.2" ry="2.2" fill="#f43f5e"/>
                    ${kawaiiEyes(54, 14, "M45 64 Q47.5 67.5 50 64 Q52.5 67.5 55 64", "#f43f5e")}
                </g>
                ${floatingSparkle}
            `;

        case "coral-octo":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ffe4e6"/>
                        <stop offset="55%" stop-color="#fb7185"/>
                        <stop offset="100%" stop-color="#e11d48"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <!-- Wiggling baby tentacles -->
                    <g class="av-ears">
                        <circle cx="24" cy="78" r="9.5" fill="#f43f5e"/>
                        <circle cx="41" cy="83" r="9.5" fill="#fb7185"/>
                        <circle cx="59" cy="83" r="9.5" fill="#fb7185"/>
                        <circle cx="76" cy="78" r="9.5" fill="#f43f5e"/>
                    </g>
                    <ellipse cx="50" cy="52" rx="32" ry="29" fill="url(#${gBody})"/>
                    ${glossHighlight}
                    ${kawaiiEyes(52, 13, "M45 61 Q50 66 55 61", "#fef08a")}
                </g>
                <g class="av-sparkle">
                    <circle cx="82" cy="24" r="4.5" fill="rgba(255,255,255,0.75)"/>
                    <circle cx="88" cy="14" r="2.8" fill="rgba(255,255,255,0.65)"/>
                </g>
            `;

        case "honey-bee":
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#fef9c3"/>
                        <stop offset="60%" stop-color="#facc15"/>
                        <stop offset="100%" stop-color="#eab308"/>
                    </radialGradient>
                </defs>
                <g class="av-bob">
                    <!-- Fluttering translucent wings -->
                    <g class="av-ears">
                        <ellipse cx="22" cy="40" rx="13" ry="9" fill="rgba(255,255,255,0.82)" transform="rotate(-24 22 40)"/>
                        <ellipse cx="78" cy="40" rx="13" ry="9" fill="rgba(255,255,255,0.82)" transform="rotate(24 78 40)"/>
                    </g>
                    <!-- Cute antennae -->
                    <path d="M40 31 Q35 19 31 20 M60 31 Q65 19 69 20" fill="none" stroke="#451a03" stroke-width="2.5" stroke-linecap="round"/>
                    <circle cx="31" cy="20" r="3" fill="#451a03"/>
                    <circle cx="69" cy="20" r="3" fill="#451a03"/>
                    <ellipse cx="50" cy="59" rx="31" ry="28" fill="url(#${gBody})"/>
                    <!-- Soft honey stripes -->
                    <path d="M22 70 Q50 76 78 70" fill="none" stroke="#451a03" stroke-width="5.5" stroke-linecap="round" opacity="0.82"/>
                    ${glossHighlight}
                    ${kawaiiEyes(53, 13, "M45 61 Q50 66 55 61", "#fb7185")}
                </g>
                ${floatingSparkle}
            `;

        case "luma-sprite":
        default:
            return `
                <defs>
                    <radialGradient id="${gBody}" cx="35%" cy="28%" r="72%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="40%" stop-color="#ddd6fe"/>
                        <stop offset="78%" stop-color="#818cf8"/>
                        <stop offset="100%" stop-color="#ec4899"/>
                    </radialGradient>
                    <radialGradient id="${gHi}" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#fef08a" stop-opacity="0.9"/>
                        <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
                    </radialGradient>
                </defs>
                <circle cx="50" cy="54" r="40" fill="url(#${gHi})" opacity="0.45"/>
                <g class="av-bob">
                    <rect x="19" y="21" width="62" height="62" rx="24" fill="url(#${gBody})" stroke="rgba(255,255,255,0.88)" stroke-width="2.2"/>
                    ${glossHighlight}
                    ${kawaiiEyes(52, 12.5, "M44 61 Q50 67.5 56 61", "#f472b6")}
                </g>
                ${floatingSparkle}
            `;
    }
}

/**
 * Renders a cute, live-animated SVG character avatar (or crisp framed profile photo if photoUrl is set).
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