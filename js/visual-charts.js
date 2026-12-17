import { escapeHtml } from "./state.js";
import { renderAnimatedAvatar, renderKawaiiIcon } from "./avatars.js";

let vcUid = 0;
function nextVcId(prefix = "vc") {
    vcUid += 1;
    return `${prefix}_${vcUid}`;
}

const NUTRIENT_KEYS = ["iron", "calcium", "folate", "fiber", "protein", "carbs"];
const NUTRIENT_PALETTES = {
    iron:    { top: "#fda4af", left: "#fb7185", right: "#e11d48" },
    calcium: { top: "#bae6fd", left: "#38bdf8", right: "#0284c7" },
    folate:  { top: "#bbf7d0", left: "#34d399", right: "#059669" },
    fiber:   { top: "#fde68a", left: "#fbbf24", right: "#d97706" },
    protein: { top: "#ddd6fe", left: "#a78bfa", right: "#7c3aed" },
    carbs:   { top: "#fed7aa", left: "#fb923c", right: "#ea580c" }
};

function makeIsoPillar(cx, baseY, h, w, d, topCol, leftCol, rightCol, delayMs = 0) {
    const safeH = Math.max(4, h);
    const topY = baseY - safeH;
    return `
        <g class="vc-iso-tower" style="animation-delay:${delayMs}ms;">
            <polygon points="${cx},${topY - d} ${cx + w},${topY} ${cx},${topY + d} ${cx - w},${topY}" fill="${topCol}" stroke="rgba(255,255,255,0.85)" stroke-width="0.9"/>
            <polygon points="${cx - w},${topY} ${cx},${topY + d} ${cx},${baseY + d} ${cx - w},${baseY}" fill="${leftCol}"/>
            <polygon points="${cx + w},${topY} ${cx},${topY + d} ${cx},${baseY + d} ${cx + w},${baseY}" fill="${rightCol}"/>
        </g>
    `;
}

// ============================================================================
// 1. SHARED 3D / ISOMETRIC FULL-WIDTH NUTRITION PREVIEW (MEALS + BABY CARE)
// ============================================================================

export function render3DNutritionOrbSVG(pct = 0, { isUnder18 = false, centerText = "" } = {}) {
    const id = nextVcId("nOrb");
    const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
    const fillH = Math.round((Math.max(8, clamped) / 100) * 52);
    const fillY = 66 - fillH;

    return `
        <div class="w-14 h-14 flex-shrink-0 flex items-center justify-center relative">
            <svg viewBox="0 0 76 76" class="w-full h-full overflow-visible vc-float-soft">
                <defs>
                    <clipPath id="${id}_clip">
                        <circle cx="38" cy="38" r="26"/>
                    </clipPath>
                    <linearGradient id="${id}_liq" x1="0%" y1="0%" x2="100%" y2="100%">
                        ${isUnder18
                            ? `<stop offset="0%" stop-color="#34d399"/><stop offset="52%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#f472b6"/>`
                            : `<stop offset="0%" stop-color="#a855f7"/><stop offset="55%" stop-color="#ec4899"/><stop offset="100%" stop-color="#f59e0b"/>`
                        }
                    </linearGradient>
                    <radialGradient id="${id}_glass" cx="30%" cy="25%" r="72%">
                        <stop offset="0%" stop-color="rgba(255,255,255,0.72)"/>
                        <stop offset="60%" stop-color="rgba(255,255,255,0.18)"/>
                        <stop offset="100%" stop-color="rgba(15,23,42,0.14)"/>
                    </radialGradient>
                </defs>
                <ellipse cx="38" cy="70" rx="18" ry="4" fill="rgba(15,23,42,0.16)"/>
                <circle cx="38" cy="38" r="27" fill="url(#${id}_glass)" stroke="rgba(255,255,255,0.88)" stroke-width="2.2"/>
                <g clip-path="url(#${id}_clip)">
                    <g class="bc-milk-wave-group">
                        <path d="M-16 ${fillY} Q0 ${fillY - 4} 16 ${fillY} T48 ${fillY} T80 ${fillY} T112 ${fillY} L112 72 L-16 72 Z" fill="url(#${id}_liq)" opacity="0.92"/>
                        <path d="M-16 ${fillY + 2} Q2 ${fillY + 5} 18 ${fillY + 2} T52 ${fillY + 2} T86 ${fillY + 2} L86 72 L-16 72 Z" fill="rgba(255,255,255,0.28)"/>
                    </g>
                    <circle class="bc-milk-bubble" cx="30" cy="58" r="2" fill="#ffffff" opacity="0.85"/>
                    <circle class="bc-milk-bubble" style="animation-delay:-1.2s;" cx="46" cy="60" r="1.6" fill="#ffffff" opacity="0.8"/>
                </g>
                <ellipse cx="28" cy="25" rx="7.5" ry="3.5" fill="rgba(255,255,255,0.68)" transform="rotate(-28 28 25)"/>
                <text x="38" y="42" text-anchor="middle" font-size="11.5" font-weight="900" fill="#ffffff" style="text-shadow:0 1px 4px rgba(15,23,42,0.55);" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(centerText || `${clamped}%`)}</text>
                <path class="kw-star" d="M62 15 L63.5 10 L65 15 L70 16.5 L65 18 L63.5 23 L62 18 L57 16.5 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

function renderMiniIsoNutrientPillar(key, pct = 0, idx = 0) {
    const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
    const h = clamped > 0 ? Math.max(7, Math.round((clamped / 100) * 26)) : 4;
    const pal = clamped >= 80
        ? { top: "#a7f3d0", left: "#34d399", right: "#059669" }
        : clamped >= 40
            ? { top: "#fde68a", left: "#fbbf24", right: "#d97706" }
            : NUTRIENT_PALETTES[key] || { top: "#fda4af", left: "#fb7185", right: "#e11d48" };

    return `
        <svg viewBox="0 0 40 42" class="w-8 h-9 flex-shrink-0 overflow-visible" aria-hidden="true">
            <polygon points="20,28 34,34 20,40 6,34" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.45)" stroke-width="0.9"/>
            ${makeIsoPillar(20, 34, h, 8.5, 4.5, pal.top, pal.left, pal.right, idx * 65)}
            ${clamped >= 80 ? `<path class="kw-star" d="M32 8 L33.2 4.5 L34.4 8 L38 9.2 L34.4 10.4 L33.2 14 L32 10.4 L28.5 9.2 Z" fill="#fef08a"/>` : ""}
        </svg>
    `;
}

export function render3DNutritionPreviewBanner({
    profile = null,
    title = "Live Nutrition Preview",
    dayFull = "Today",
    stageBadge = "",
    stagePillClass = "app-pill",
    subtitle = "",
    weekDays = [],
    selectedDayKey = "monday",
    dayBtnAttr = "data-nutr-day",
    healthBtnId = "mp-open-health-btn",
    healthBtnLabel = "Health →",
    showCountToggle = false,
    countMode = "planned",
    eatenCount = 0,
    plannedCount = 0,
    isUnder18 = false,
    primaryLabel = "Planned Energy",
    primaryValueHtml = "",
    primaryPct = 0,
    statusMap = {},
    extraChipsHtml = ""
} = {}) {
    return `
        <section class="surface-card vc-nutr-banner p-4 sm:p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                    ${profile
                        ? renderAnimatedAvatar(profile.avatar, { size: "sm", photoUrl: profile.photoUrl || "", name: profile.name, interactive: false })
                        : renderKawaiiIcon("health", { size: "sm", animate: false })
                    }
                    <div class="min-w-0">
                        <h2 class="font-display font-extrabold text-sm sm:text-base flex flex-wrap items-center gap-1.5">
                            <span>${escapeHtml(title)} • ${escapeHtml(dayFull)}</span>
                            ${stageBadge ? `<span class="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${stagePillClass}">${escapeHtml(stageBadge)}</span>` : ""}
                            <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full app-pill">Synced to Health</span>
                        </h2>
                        ${subtitle ? `<p class="text-[11px] muted-text mt-0.5">${subtitle}</p>` : ""}
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    ${showCountToggle ? `
                        <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[10.5px] font-bold mr-1">
                            <button type="button" data-preview-count-mode="planned" class="px-2 py-0.5 rounded-full ${countMode === "planned" ? "btn-primary" : ""}">All Planned</button>
                            <button type="button" data-preview-count-mode="eaten" class="px-2 py-0.5 rounded-full ${countMode === "eaten" ? "btn-primary" : ""}">Eaten (${eatenCount}/${plannedCount})</button>
                        </div>
                    ` : ""}
                    ${weekDays.map((d) => `
                        <button
                            type="button"
                            ${dayBtnAttr}="${escapeHtml(d.key)}"
                            class="px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${d.key === selectedDayKey ? "btn-primary" : "btn-secondary"}"
                        >
                            ${escapeHtml(d.short)}
                        </button>
                    `).join("")}
                    <button type="button" id="${escapeHtml(healthBtnId)}" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ml-1">
                        ${renderKawaiiIcon("health", { size: "xs", animate: false })}
                        <span>${escapeHtml(healthBtnLabel)}</span>
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                <div class="subtle-card p-3 lg:col-span-4 flex items-center gap-3">
                    ${render3DNutritionOrbSVG(primaryPct, { isUnder18 })}
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex items-center justify-between gap-2 text-xs font-bold">
                            <span class="muted-text truncate">${escapeHtml(primaryLabel)}</span>
                            <span class="font-display font-extrabold text-xs sm:text-sm flex-shrink-0">${primaryValueHtml}</span>
                        </div>
                        <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full transition-all duration-500" style="width:${Math.min(100, Math.max(0, primaryPct))}%; background:${isUnder18 ? "linear-gradient(90deg, #34d399, #fbbf24, #f472b6)" : "var(--accent-gradient)"};"></div>
                        </div>
                        ${extraChipsHtml ? `<div class="flex flex-wrap gap-1 pt-0.5">${extraChipsHtml}</div>` : ""}
                    </div>
                </div>

                <div class="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                    ${NUTRIENT_KEYS.map((k, idx) => {
                        const info = statusMap[k] || { pct: 0, textClass: "text-rose-500", barClass: "bg-rose-500" };
                        return `
                            <div class="vc-iso-nutr-tile subtle-card px-2.5 py-2 flex flex-col justify-between gap-1">
                                <div class="flex items-center justify-between gap-1">
                                    <div class="min-w-0">
                                        <p class="text-[10.5px] font-extrabold capitalize truncate">${escapeHtml(k)}</p>
                                        <p class="text-xs font-extrabold ${info.textClass}">${info.pct}%</p>
                                    </div>
                                    ${renderMiniIsoNutrientPillar(k, info.pct, idx)}
                                </div>
                                <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                    <div class="h-full rounded-full transition-all duration-500 ${info.barClass}" style="width:${info.pct}%"></div>
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            </div>
        </section>
    `;
}

// ============================================================================
// 2. HEALTH HUB TOP 4 3D / ISOMETRIC ANIMATED ARTWORK
// ============================================================================

export function render3DReadinessCrystalSVG(score = 75, color = "#10b981") {
    const id = nextVcId("rCrys");
    const r = 30;
    const circ = 2 * Math.PI * r;
    const offset = circ - (Math.min(100, Math.max(0, score)) / 100) * circ;

    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 76 76" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_top" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="100%" stop-color="${color}"/>
                    </linearGradient>
                    <linearGradient id="${id}_side" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="${color}"/>
                        <stop offset="100%" stop-color="#1e1b4b" stop-opacity="0.65"/>
                    </linearGradient>
                </defs>
                <circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5"/>
                <circle cx="38" cy="38" r="${r}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:${color};" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
                <g class="vc-crystal-float">
                    <polygon points="38,14 54,32 38,42 22,32" fill="url(#${id}_top)" stroke="rgba(255,255,255,0.9)" stroke-width="1.2"/>
                    <polygon points="22,32 38,42 38,60" fill="${color}" opacity="0.88"/>
                    <polygon points="54,32 38,42 38,60" fill="url(#${id}_side)" opacity="0.85"/>
                    <polygon points="38,14 45,32 38,42 31,32" fill="rgba(255,255,255,0.42)"/>
                </g>
                <text x="38" y="42" text-anchor="middle" font-size="11.5" font-weight="900" fill="#ffffff" style="text-shadow:0 1px 4px rgba(15,23,42,0.65);" font-family="Plus Jakarta Sans, sans-serif">${score}</text>
                <path class="kw-star" d="M62 14 L63.5 9 L65 14 L70 15.5 L65 17 L63.5 22 L62 17 L57 15.5 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

export function render3DEnergyBowlSVG(pct = 50, isUnder18 = false) {
    const id = nextVcId("eBowl");
    const clamped = Math.min(100, Math.max(8, Number(pct) || 0));
    const fillH = Math.round((clamped / 100) * 28);
    const fillY = 66 - fillH;

    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 76 76" class="w-full h-full overflow-visible vc-float-soft">
                <defs>
                    <clipPath id="${id}_clip">
                        <path d="M12 36 L64 36 C63 58 53 68 38 68 C23 68 13 58 12 36 Z"/>
                    </clipPath>
                    <linearGradient id="${id}_liq" x1="0%" y1="0%" x2="100%" y2="100%">
                        ${isUnder18
                            ? `<stop offset="0%" stop-color="#4ade80"/><stop offset="50%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#fb7185"/>`
                            : `<stop offset="0%" stop-color="#fde047"/><stop offset="55%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#fb7185"/>`
                        }
                    </linearGradient>
                </defs>
                <ellipse cx="38" cy="70" rx="20" ry="4" fill="rgba(15,23,42,0.14)"/>
                <path class="vc-steam" d="M27 24 Q25 18 29 14" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="2.2" stroke-linecap="round"/>
                <path class="vc-steam" style="animation-delay:-0.8s;" d="M38 22 Q36 15 40 11" fill="none" stroke="rgba(254,240,138,0.85)" stroke-width="2.2" stroke-linecap="round"/>
                <path class="vc-steam" style="animation-delay:-1.5s;" d="M49 24 Q47 18 51 14" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M12 36 L64 36 C63 58 53 68 38 68 C23 68 13 58 12 36 Z" fill="rgba(255,255,255,0.45)" stroke="#ffffff" stroke-width="2.4"/>
                <g clip-path="url(#${id}_clip)">
                    <g class="bc-milk-wave-group">
                        <path d="M-14 ${fillY} Q2 ${fillY - 3} 18 ${fillY} T50 ${fillY} T82 ${fillY} L82 72 L-14 72 Z" fill="url(#${id}_liq)"/>
                    </g>
                </g>
                <ellipse cx="38" cy="36" rx="26" ry="6.5" fill="rgba(255,255,255,0.52)" stroke="#ffffff" stroke-width="2"/>
                <g class="kw-eyes">
                    <circle cx="31" cy="52" r="2.4" fill="#1e1b4b"/>
                    <circle cx="45" cy="52" r="2.4" fill="#1e1b4b"/>
                    <circle cx="31.8" cy="51.2" r="0.8" fill="#ffffff"/>
                    <circle cx="45.8" cy="51.2" r="0.8" fill="#ffffff"/>
                </g>
                <path d="M35 56 Q38 59.5 41 56" fill="none" stroke="#1e1b4b" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
        </div>
    `;
}

export function render3DActiveTowersSVG(pct = 40, activeDays = 2) {
    const id = nextVcId("aTow");
    const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
    const h1 = Math.max(10, Math.round(12 + (clamped / 100) * 14));
    const h2 = Math.max(14, Math.round(18 + (clamped / 100) * 20));
    const h3 = Math.max(18, Math.round(22 + (clamped / 100) * 26));

    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 80 78" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_base" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="rgba(255,255,255,0.65)"/>
                        <stop offset="100%" stop-color="rgba(16,185,129,0.28)"/>
                    </linearGradient>
                </defs>
                <polygon points="40,50 74,64 40,75 6,64" fill="url(#${id}_base)" stroke="rgba(255,255,255,0.75)" stroke-width="1.2"/>
                ${makeIsoPillar(22, 62, h1, 8.5, 4.5, "#bbf7d0", "#34d399", "#059669", 0)}
                ${makeIsoPillar(40, 65, h2, 8.5, 4.5, "#bae6fd", "#38bdf8", "#0284c7", 90)}
                ${makeIsoPillar(58, 62, h3, 8.5, 4.5, "#ddd6fe", "#a78bfa", "#7c3aed", 180)}
                <path class="kw-star" d="M58 10 L60 4 L62 10 L68 12 L62 14 L60 20 L58 14 L52 12 Z" fill="#fde047"/>
                ${activeDays >= 5 ? `<circle class="kw-star" style="animation-delay:-0.9s;" cx="20" cy="24" r="2.4" fill="#34d399"/>` : ""}
            </svg>
        </div>
    `;
}

export function render3DVitalsHeartSVG(hasData = false) {
    const id = nextVcId("vHrt");
    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 76 76" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_ht" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#fda4af"/>
                        <stop offset="55%" stop-color="#ec4899"/>
                        <stop offset="100%" stop-color="#8b5cf6"/>
                    </linearGradient>
                </defs>
                <ellipse cx="38" cy="68" rx="22" ry="5" fill="rgba(139,92,246,0.20)" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
                <g class="vc-heart-beat">
                    <path d="M38 62 C38 62 12 45 12 28 C12 18 20 12 28 12 C33 12 36.5 15 38 19 C39.5 15 43 12 48 12 C56 12 64 18 64 28 C64 45 38 62 38 62 Z" fill="url(#${id}_ht)" stroke="#ffffff" stroke-width="2.4"/>
                    <ellipse cx="25" cy="23" rx="6" ry="3" fill="rgba(255,255,255,0.52)" transform="rotate(-26 25 23)"/>
                </g>
                <path class="med-ekg-path" d="M16 37 L27 37 L31 28 L36 45 L41 31 L45 37 L60 37" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
                ${hasData ? `<path class="kw-star" d="M62 14 L63.5 9 L65 14 L70 15.5 L65 17 L63.5 22 L62 17 L57 15.5 Z" fill="#fef08a"/>` : ""}
            </svg>
        </div>
    `;
}

// ============================================================================
// 3. HOME TOP 4 + EXPERT HYDRATION TUMBLER 3D ARTWORK
// ============================================================================

export function render3DHydrationTumblerSVG(pct = 0, { sizeClass = "w-14 h-16", showFace = true } = {}) {
    const id = nextVcId("hTmb");
    const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
    const fillH = Math.round((Math.max(8, clamped) / 100) * 60);
    const fillY = 86 - fillH;

    return `
        <div class="${sizeClass} flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 80 96" class="w-full h-full overflow-visible bc-bottle-float">
                <defs>
                    <clipPath id="${id}_clip">
                        <path d="M18 18 L62 18 L57 84 C56.5 88 52 90 40 90 C28 90 23.5 88 23 84 Z"/>
                    </clipPath>
                    <linearGradient id="${id}_wat" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#bae6fd"/>
                        <stop offset="45%" stop-color="#38bdf8"/>
                        <stop offset="100%" stop-color="#0284c7"/>
                    </linearGradient>
                </defs>
                <ellipse cx="40" cy="92" rx="22" ry="4" fill="rgba(14,165,233,0.18)"/>
                <path d="M17 17 L63 17 L58 84 C57.4 89 52 91 40 91 C28 91 22.6 89 22 84 Z" fill="rgba(224,242,254,0.45)" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round"/>
                <g clip-path="url(#${id}_clip)">
                    <g class="bc-milk-wave-group">
                        <path d="M-18 ${fillY} Q-2 ${fillY - 4} 14 ${fillY} T46 ${fillY} T78 ${fillY} T110 ${fillY} L110 94 L-18 94 Z" fill="url(#${id}_wat)"/>
                        <path d="M-18 ${fillY + 3} Q0 ${fillY + 6} 18 ${fillY + 3} T54 ${fillY + 3} T90 ${fillY + 3} L90 94 L-18 94 Z" fill="rgba(255,255,255,0.28)"/>
                    </g>
                    <circle class="bc-milk-bubble" cx="31" cy="80" r="2.2" fill="#ffffff" opacity="0.85"/>
                    <circle class="bc-milk-bubble" style="animation-delay:-0.9s;" cx="49" cy="82" r="1.9" fill="#ffffff" opacity="0.8"/>
                    <circle class="bc-milk-bubble" style="animation-delay:-1.7s;" cx="40" cy="84" r="1.5" fill="#ffffff" opacity="0.75"/>
                </g>
                <ellipse cx="40" cy="17" rx="23" ry="5" fill="rgba(255,255,255,0.62)" stroke="#ffffff" stroke-width="2"/>
                <line x1="51" y1="36" x2="57" y2="36" stroke="rgba(255,255,255,0.75)" stroke-width="1.8" stroke-linecap="round"/>
                <line x1="52" y1="52" x2="56" y2="52" stroke="rgba(255,255,255,0.75)" stroke-width="1.8" stroke-linecap="round"/>
                <line x1="50" y1="68" x2="55" y2="68" stroke="rgba(255,255,255,0.75)" stroke-width="1.8" stroke-linecap="round"/>
                <rect x="23" y="26" width="5.5" height="48" rx="3" fill="rgba(255,255,255,0.45)"/>
                ${showFace ? `
                    <g class="kw-eyes">
                        <circle cx="33" cy="56" r="2.8" fill="#0f172a"/>
                        <circle cx="47" cy="56" r="2.8" fill="#0f172a"/>
                        <circle cx="33.9" cy="55.1" r="1" fill="#ffffff"/>
                        <circle cx="47.9" cy="55.1" r="1" fill="#ffffff"/>
                    </g>
                    <ellipse cx="27" cy="60.5" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.55"/>
                    <ellipse cx="53" cy="60.5" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.55"/>
                    <path d="M36.5 60.5 Q40 64.5 43.5 60.5" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
                ` : ""}
                <path class="kw-star" d="M67 14 L68.8 9 L70.6 14 L75.5 15.8 L70.6 17.6 L68.8 22.5 L67 17.6 L62 15.8 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

export function render3DFocusPrismSVG(pct = 0) {
    const id = nextVcId("fPrsm");
    const r = 28;
    const circ = 2 * Math.PI * r;
    const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;

    return `
        <div class="w-14 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 76 76" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_g" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#fde047"/>
                        <stop offset="55%" stop-color="#fb923c"/>
                        <stop offset="100%" stop-color="#f43f5e"/>
                    </linearGradient>
                </defs>
                <circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5"/>
                <circle cx="38" cy="38" r="${r}" fill="none" stroke="url(#${id}_g)" stroke-width="5" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:#fb923c;" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
                <g class="vc-crystal-float">
                    <polygon points="38,16 54,36 38,44 22,36" fill="#fed7aa" stroke="#ffffff" stroke-width="1.4"/>
                    <polygon points="22,36 38,44 38,58" fill="#fb923c"/>
                    <polygon points="54,36 38,44 38,58" fill="#ea580c"/>
                    <circle cx="38" cy="34" r="5" fill="#ffffff"/>
                    <circle cx="38" cy="34" r="2.4" fill="#f43f5e"/>
                </g>
                <path class="kw-star" d="M62 15 L63.5 10 L65 15 L70 16.5 L65 18 L63.5 23 L62 18 L57 16.5 Z" fill="#fde047"/>
            </svg>
        </div>
    `;
}

export function render3DHabitsCubesSVG(pct = 0) {
    const id = nextVcId("hCub");
    const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
    const h1 = 14;
    const h2 = clamped >= 35 ? 24 : 12;
    const h3 = clamped >= 70 ? 35 : 14;

    return `
        <div class="w-14 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 80 78" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_base" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="rgba(255,255,255,0.65)"/>
                        <stop offset="100%" stop-color="rgba(168,85,247,0.30)"/>
                    </linearGradient>
                </defs>
                <polygon points="40,52 74,65 40,76 6,65" fill="url(#${id}_base)" stroke="rgba(255,255,255,0.75)" stroke-width="1.2"/>
                ${makeIsoPillar(22, 63, h1, 8.5, 4.5, "#f5d0fe", "#e879f9", "#c026d3", 0)}
                ${makeIsoPillar(40, 66, h2, 8.5, 4.5, "#ddd6fe", "#a855f7", "#7c3aed", 85)}
                ${makeIsoPillar(58, 63, h3, 8.5, 4.5, "#fef08a", "#fbbf24", "#d97706", 170)}
                <path class="kw-star" d="M58 10 L60.5 4 L63 10 L69 12.5 L63 15 L60.5 21 L58 15 L52 12.5 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

export function render3DSpendVaultSVG(pct = 0, isOver = false) {
    const id = nextVcId("sVlt");
    const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
    const coins = Math.max(2, Math.min(5, Math.ceil((clamped || 20) / 20)));
    const topC = isOver ? "#fda4af" : "#fef08a";
    const sideC = isOver ? "#f43f5e" : "#f59e0b";
    const barH = Math.max(12, Math.round((Math.max(18, clamped) / 100) * 38));

    return `
        <div class="w-14 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 80 78" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_base" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="rgba(255,255,255,0.65)"/>
                        <stop offset="100%" stop-color="rgba(20,184,166,0.30)"/>
                    </linearGradient>
                </defs>
                <polygon points="40,52 74,65 40,76 6,65" fill="url(#${id}_base)" stroke="rgba(255,255,255,0.75)" stroke-width="1.2"/>
                ${makeIsoPillar(26, 64, barH, 10, 5.2, isOver ? "#fecdd3" : "#99f6e4", isOver ? "#fb7185" : "#2dd4bf", isOver ? "#e11d48" : "#0f766e", 0)}
                <g class="vc-float-soft">
                    ${Array.from({ length: coins }).map((_, i) => {
                        const cy = 62 - i * 7.5;
                        return `
                            <ellipse cx="54" cy="${cy + 3.2}" rx="12" ry="5.5" fill="${sideC}"/>
                            <ellipse cx="54" cy="${cy}" rx="12" ry="5.5" fill="${topC}" stroke="#ffffff" stroke-width="1.1"/>
                        `;
                    }).join("")}
                </g>
                <path class="kw-star" d="M24 12 L25.8 7 L27.6 12 L32.5 13.8 L27.6 15.6 L25.8 20.5 L24 15.6 L19 13.8 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

export function render3DSchoolPrismSVG(pct = 40) {
    const h = Math.max(14, Math.round((Math.min(100, Math.max(20, pct)) / 100) * 34));
    return `
        <div class="w-14 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 80 78" class="w-full h-full overflow-visible">
                <polygon points="40,52 74,65 40,76 6,65" fill="rgba(191,219,254,0.45)" stroke="rgba(255,255,255,0.75)" stroke-width="1.2"/>
                ${makeIsoPillar(40, 64, h, 14, 7, "#bae6fd", "#60a5fa", "#2563eb", 0)}
                <path class="kw-star" d="M60 14 L62 8 L64 14 L70 16 L64 18 L62 24 L60 18 L54 16 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

// ============================================================================
// 4. EXPERT MOOD WEATHER DIORAMA + 3D 5-CELL ENERGY CORE
// ============================================================================

export function render3DMoodWeatherSVG(mood = "🙂") {
    const id = nextVcId("mWth");

    if (mood === "🥰") {
        return `
            <svg viewBox="0 0 88 76" class="w-20 h-16 flex-shrink-0 overflow-visible vc-float-soft">
                <defs>
                    <radialGradient id="${id}_sun" cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stop-color="#fef9c3"/><stop offset="55%" stop-color="#fde047"/><stop offset="100%" stop-color="#f59e0b"/>
                    </radialGradient>
                </defs>
                <g class="kw-sun-rays" stroke="#fde047" stroke-width="4.2" stroke-linecap="round" style="transform-origin:44px 38px;">
                    <line x1="44" y1="6" x2="44" y2="14"/><line x1="44" y1="62" x2="44" y2="70"/>
                    <line x1="12" y1="38" x2="20" y2="38"/><line x1="68" y1="38" x2="76" y2="38"/>
                    <line x1="21" y1="15" x2="26" y2="20"/><line x1="62" y1="56" x2="67" y2="61"/>
                    <line x1="67" y1="15" x2="62" y2="20"/><line x1="26" y1="56" x2="21" y2="61"/>
                </g>
                <circle cx="44" cy="38" r="20" fill="url(#${id}_sun)" stroke="#ffffff" stroke-width="2.4"/>
                <path d="M35 36 Q38 33 41 36 M47 36 Q50 33 53 36" fill="none" stroke="#78350f" stroke-width="2.1" stroke-linecap="round"/>
                <ellipse cx="32" cy="41" rx="3.4" ry="2" fill="#fb7185" opacity="0.7"/>
                <ellipse cx="56" cy="41" rx="3.4" ry="2" fill="#fb7185" opacity="0.7"/>
                <path d="M40 42 Q44 46.5 48 42" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
                <path class="kw-star" d="M72 16 C72 16 66 12 66 8.5 C66 6.8 67.4 5.5 69 5.5 C70.2 5.5 71.3 6.2 72 7.2 C72.7 6.2 73.8 5.5 75 5.5 C76.6 5.5 78 6.8 78 8.5 C78 12 72 16 72 16 Z" fill="#f472b6"/>
            </svg>
        `;
    }

    if (mood === "😊") {
        return `
            <svg viewBox="0 0 88 76" class="w-20 h-16 flex-shrink-0 overflow-visible vc-float-soft">
                <path d="M16 52 A28 28 0 0 1 72 52" fill="none" stroke="#fb7185" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
                <path d="M21 52 A23 23 0 0 1 67 52" fill="none" stroke="#fde047" stroke-width="5" stroke-linecap="round" opacity="0.9"/>
                <path d="M26 52 A18 18 0 0 1 62 52" fill="none" stroke="#38bdf8" stroke-width="5" stroke-linecap="round" opacity="0.88"/>
                <g class="kw-cloud-bob">
                    <path d="M23 64 C16 64 13 58 15 52 C17 47 22 45 27 46 C30 38 39 35 47 37 C54 38 59 43 61 48 C67 47 73 51 73 57 C73 62 68 64 63 64 Z" fill="#ffffff" stroke="#e0f2fe" stroke-width="2"/>
                    <g class="kw-eyes">
                        <circle cx="37" cy="54" r="2.6" fill="#1e1b4b"/><circle cx="51" cy="54" r="2.6" fill="#1e1b4b"/>
                    </g>
                    <ellipse cx="31" cy="57.5" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.6"/>
                    <ellipse cx="57" cy="57.5" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.6"/>
                    <path d="M41 56.5 Q44 60 47 56.5" fill="none" stroke="#1e1b4b" stroke-width="1.9" stroke-linecap="round"/>
                </g>
            </svg>
        `;
    }

    if (mood === "😣") {
        return `
            <svg viewBox="0 0 88 76" class="w-20 h-16 flex-shrink-0 overflow-visible vc-float-soft">
                <g class="kw-cloud-bob">
                    <path d="M22 52 C15 52 12 46 14 40 C16 34 21 32 27 33 C30 24 40 20 49 22 C57 24 62 29 64 35 C71 34 77 38 77 45 C77 50 72 52 66 52 Z" fill="#cbd5e1" stroke="#ffffff" stroke-width="2"/>
                    <circle cx="37" cy="40" r="2.5" fill="#334155"/><circle cx="51" cy="40" r="2.5" fill="#334155"/>
                    <path d="M40 46 Q44 43 48 46" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round"/>
                </g>
                <path class="kw-rain-drop" d="M32 54 C32 54 28 60 28 62.5 C28 64.5 29.8 66 32 66 C34.2 66 36 64.5 36 62.5 C36 60 32 54 32 54 Z" fill="#38bdf8"/>
                <path class="kw-rain-drop" style="animation-delay:-0.5s;" d="M52 55 C52 55 48 61 48 63.5 C48 65.5 49.8 67 52 67 C54.2 67 56 65.5 56 63.5 C56 61 52 55 52 55 Z" fill="#60a5fa"/>
            </svg>
        `;
    }

    if (mood === "😐") {
        return `
            <svg viewBox="0 0 88 76" class="w-20 h-16 flex-shrink-0 overflow-visible vc-float-soft">
                <g class="kw-cloud-bob">
                    <path d="M22 58 C15 58 12 52 14 46 C16 40 21 38 27 39 C30 30 40 26 49 28 C57 30 62 35 64 41 C71 40 77 44 77 51 C77 56 72 58 66 58 Z" fill="#e2e8f0" stroke="#ffffff" stroke-width="2.2"/>
                    <g class="kw-eyes">
                        <circle cx="37" cy="46" r="2.6" fill="#334155"/><circle cx="51" cy="46" r="2.6" fill="#334155"/>
                    </g>
                    <line x1="40" y1="51.5" x2="48" y2="51.5" stroke="#334155" stroke-width="2" stroke-linecap="round"/>
                </g>
            </svg>
        `;
    }

    return `
        <svg viewBox="0 0 88 76" class="w-20 h-16 flex-shrink-0 overflow-visible vc-float-soft">
            <circle cx="58" cy="24" r="13" fill="#fde047" stroke="#fef9c3" stroke-width="2"/>
            <g class="kw-cloud-bob">
                <path d="M20 60 C13 60 10 54 12 48 C14 42 19 40 25 41 C28 32 38 28 47 30 C55 32 60 37 62 43 C69 42 75 46 75 53 C75 58 70 60 64 60 Z" fill="#ffffff" stroke="#dbeafe" stroke-width="2.2"/>
                <g class="kw-eyes">
                    <circle cx="35" cy="48" r="2.7" fill="#1e1b4b"/><circle cx="49" cy="48" r="2.7" fill="#1e1b4b"/>
                </g>
                <ellipse cx="29" cy="52" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.55"/>
                <ellipse cx="55" cy="52" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.55"/>
                <path d="M39 51.5 Q42 55 45 51.5" fill="none" stroke="#1e1b4b" stroke-width="1.9" stroke-linecap="round"/>
            </g>
        </svg>
    `;
}

export function render3DEnergyCoreSVG(energy = 3) {
    const lvl = Math.min(5, Math.max(1, Number(energy) || 3));
    const cellColors = [
        { top: "#fda4af", left: "#fb7185", right: "#e11d48" },
        { top: "#fde68a", left: "#fbbf24", right: "#d97706" },
        { top: "#bae6fd", left: "#38bdf8", right: "#0284c7" },
        { top: "#a7f3d0", left: "#34d399", right: "#059669" },
        { top: "#ddd6fe", left: "#a855f7", right: "#7c3aed" }
    ];

    return `
        <svg viewBox="0 0 110 54" class="w-28 h-12 flex-shrink-0 overflow-visible" aria-hidden="true">
            ${[0, 1, 2, 3, 4].map((i) => {
                const active = i < lvl;
                const cx = 14 + i * 20;
                const h = 10 + i * 6;
                const c = active ? cellColors[i] : { top: "rgba(148,163,184,0.35)", left: "rgba(148,163,184,0.22)", right: "rgba(100,116,139,0.28)" };
                return makeIsoPillar(cx, 44, h, 7.5, 4, c.top, c.left, c.right, i * 55);
            }).join("")}
        </svg>
    `;
}

// ============================================================================
// 5. 3D ISOMETRIC 7-DAY WEEKLY WELLNESS & ACTIVITY SKYLINE
// ============================================================================

export function render3DWeeklySkyline({
    daysOrder = [],
    dayLabels = {},
    weeklyLog = {},
    sleepArr = [],
    activeMinsArr = [],
    selectedDayKey = "monday",
    canEdit = true
} = {}) {
    const maxSleep = Math.max(10, ...sleepArr.map((x) => Number(x) || 0));
    const maxActive = Math.max(60, ...activeMinsArr.map((x) => Number(x) || 0));

    return `
        <div class="vc-skyline-stage">
            <div class="grid grid-cols-7 gap-1.5 sm:gap-2.5 items-end pt-2">
                ${daysOrder.map((dk, idx) => {
                    const entry = weeklyLog[dk] || {};
                    const mood = entry.mood || "·";
                    const energy = Number(entry.energy) || 0;
                    const sleepH = Number(sleepArr[idx]) || 0;
                    const actM = Number(activeMinsArr[idx]) || 0;
                    const sTower = sleepH > 0 ? Math.max(10, Math.round((sleepH / maxSleep) * 62)) : 5;
                    const aTower = actM > 0 ? Math.max(10, Math.round((actM / maxActive) * 62)) : 5;
                    const isSelected = dk === selectedDayKey;
                    const eDots = energy > 0 ? "⚡".repeat(Math.min(5, energy)) : "—";

                    return `
                        <button
                            type="button"
                            data-skyline-day="${escapeHtml(dk)}"
                            class="vc-skyline-day-col ${isSelected ? "is-selected" : ""}"
                            title="${canEdit ? `Tap to edit ${dayLabels[dk]}'s wellness log` : dayLabels[dk]} • Sleep ${sleepH}h • Active ${actM}m"
                        >
                            <span class="vc-skyline-mood-orb" style="animation-delay:${idx * 140}ms;">${escapeHtml(mood)}</span>

                            <svg viewBox="0 0 76 96" class="w-full max-w-[78px] h-28 sm:h-32 overflow-visible mx-auto">
                                <polygon points="38,68 72,81 38,93 4,81" fill="${isSelected ? "rgba(139,92,246,0.28)" : "rgba(255,255,255,0.24)"}" stroke="${isSelected ? "rgba(192,132,252,0.9)" : "rgba(255,255,255,0.55)"}" stroke-width="1.3"/>
                                ${makeIsoPillar(26, 78, sTower, 10.5, 5.5, "#bae6fd", "#38bdf8", "#0284c7", idx * 50)}
                                ${makeIsoPillar(50, 78, aTower, 10.5, 5.5, "#bbf7d0", "#34d399", "#059669", idx * 50 + 60)}
                            </svg>

                            <div class="space-y-0.5 text-center leading-tight">
                                <p class="text-[11px] font-extrabold ${isSelected ? "text-violet-500 dark:text-violet-300" : ""}">${escapeHtml(dayLabels[dk] || dk)}</p>
                                <p class="text-[9.5px] font-bold text-sky-500">${sleepH > 0 ? `${sleepH}h` : "--"}</p>
                                <p class="text-[9.5px] font-bold text-emerald-500">${actM > 0 ? `${actM}m` : "--"}</p>
                                <p class="text-[8.5px] opacity-85 truncate">${eDots}</p>
                            </div>
                        </button>
                    `;
                }).join("")}
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-3 mt-2 border-t app-border text-[10.5px] font-bold muted-text">
                <div class="flex flex-wrap items-center gap-3">
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-sky-400"></span> Sleep Crystal (hrs)</span>
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-400"></span> Active Pillar (min)</span>
                    <span class="inline-flex items-center gap-1.5"><span>⚡</span> Energy Level</span>
                </div>
                <span>${canEdit ? "Tap any day pedestal to edit log ✨" : ""}</span>
            </div>
        </div>
    `;
}

// ============================================================================
// 6. MONEY & BUDGETS 3D / ISOMETRIC PFM VISUALS + 6-MONTH CASHFLOW SKYLINE
// ============================================================================

export function render3DSafeSpendVaultSVG(pct = 60, isNegative = false) {
    const id = nextVcId("finVlt");
    const clamped = Math.min(100, Math.max(8, Number(pct) || 0));
    const fillH = Math.round((clamped / 100) * 44);
    const fillY = 66 - fillH;

    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 76 76" class="w-full h-full overflow-visible vc-float-soft">
                <defs>
                    <clipPath id="${id}_clip">
                        <rect x="16" y="18" width="44" height="48" rx="14"/>
                    </clipPath>
                    <linearGradient id="${id}_liq" x1="0%" y1="0%" x2="0%" y2="100%">
                        ${isNegative
                            ? `<stop offset="0%" stop-color="#fda4af"/><stop offset="100%" stop-color="#e11d48"/>`
                            : `<stop offset="0%" stop-color="#99f6e4"/><stop offset="55%" stop-color="#14b8a6"/><stop offset="100%" stop-color="#059669"/>`
                        }
                    </linearGradient>
                </defs>
                <ellipse cx="38" cy="70" rx="22" ry="4.5" fill="rgba(15,23,42,0.16)"/>
                <rect x="15" y="17" width="46" height="50" rx="15" fill="rgba(255,255,255,0.45)" stroke="#ffffff" stroke-width="2.4"/>
                <g clip-path="url(#${id}_clip)">
                    <g class="bc-milk-wave-group">
                        <path d="M-16 ${fillY} Q0 ${fillY - 4} 16 ${fillY} T48 ${fillY} T80 ${fillY} T112 ${fillY} L112 72 L-16 72 Z" fill="url(#${id}_liq)"/>
                    </g>
                    <circle class="bc-milk-bubble" cx="28" cy="58" r="2.2" fill="#fef08a" opacity="0.88"/>
                    <circle class="bc-milk-bubble" style="animation-delay:-1s;" cx="46" cy="60" r="1.8" fill="#ffffff" opacity="0.85"/>
                </g>
                <circle cx="38" cy="40" r="10" fill="rgba(254,240,138,0.92)" stroke="#ffffff" stroke-width="1.8"/>
                <text x="38" y="44" text-anchor="middle" font-size="11" font-weight="900" fill="#78350f" font-family="Plus Jakarta Sans, sans-serif">$</text>
                <path class="kw-star" d="M63 14 L64.5 9 L66 14 L71 15.5 L66 17 L64.5 22 L63 17 L58 15.5 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

export function render3DSpendPaceSVG(spentPct = 0, monthPct = 50) {
    const id = nextVcId("finPace");
    const isOver = spentPct > monthPct + 10;
    const hSpent = Math.max(8, Math.round((Math.min(100, Math.max(0, spentPct)) / 100) * 38));
    const hMonth = Math.max(8, Math.round((Math.min(100, Math.max(0, monthPct)) / 100) * 38));

    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 80 78" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_base" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="rgba(255,255,255,0.65)"/>
                        <stop offset="100%" stop-color="rgba(245,158,11,0.28)"/>
                    </linearGradient>
                </defs>
                <polygon points="40,52 74,65 40,76 6,65" fill="url(#${id}_base)" stroke="rgba(255,255,255,0.75)" stroke-width="1.2"/>
                ${makeIsoPillar(27, 64, hMonth, 10, 5.2, "#bae6fd", "#38bdf8", "#0284c7", 0)}
                ${makeIsoPillar(53, 64, hSpent, 10, 5.2, isOver ? "#fecdd3" : "#fde68a", isOver ? "#fb7185" : "#fbbf24", isOver ? "#e11d48" : "#d97706", 110)}
                <path class="kw-star" d="M53 12 L54.8 7 L56.6 12 L61.5 13.8 L56.6 15.6 L54.8 20.5 L53 15.6 L48 13.8 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

export function render3DSavingsRunwaySVG(savingsRatePct = 0, runwayMonths = 0) {
    const id = nextVcId("finSav");
    const h1 = Math.max(10, Math.min(26, Math.round(10 + Math.max(0, runwayMonths) * 2.5)));
    const h2 = Math.max(14, Math.min(34, Math.round(12 + Math.max(0, savingsRatePct) * 0.45)));
    const h3 = Math.max(18, Math.min(42, Math.round(16 + Math.max(0, savingsRatePct) * 0.52)));

    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 80 78" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_base" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="rgba(255,255,255,0.65)"/>
                        <stop offset="100%" stop-color="rgba(16,185,129,0.28)"/>
                    </linearGradient>
                </defs>
                <polygon points="40,52 74,65 40,76 6,65" fill="url(#${id}_base)" stroke="rgba(255,255,255,0.75)" stroke-width="1.2"/>
                ${makeIsoPillar(22, 62, h1, 8.5, 4.5, "#bae6fd", "#38bdf8", "#0284c7", 0)}
                ${makeIsoPillar(40, 66, h2, 8.5, 4.5, "#bbf7d0", "#34d399", "#059669", 80)}
                ${makeIsoPillar(58, 62, h3, 8.5, 4.5, "#fef08a", "#fbbf24", "#d97706", 160)}
                <path class="kw-star" d="M58 10 L60 4 L62 10 L68 12 L62 14 L60 20 L58 14 L52 12 Z" fill="#fef08a"/>
            </svg>
        </div>
    `;
}

export function render3DRecurringRadarSVG(loadPct = 0, hasDebt = false) {
    const id = nextVcId("finRad");
    const r = 28;
    const circ = 2 * Math.PI * r;
    const clamped = Math.min(100, Math.max(0, Number(loadPct) || 0));
    const offset = circ - (clamped / 100) * circ;
    const col = hasDebt && clamped > 45 ? "#f43f5e" : "#8b5cf6";

    return `
        <div class="w-16 h-16 flex-shrink-0 relative flex items-center justify-center">
            <svg viewBox="0 0 76 76" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="${id}_sh" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#c4b5fd"/>
                        <stop offset="100%" stop-color="${col}"/>
                    </linearGradient>
                </defs>
                <circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5"/>
                <circle cx="38" cy="38" r="${r}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:${col};" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
                <g class="vc-crystal-float">
                    <path d="M38 17 L54 24 V38 C54 48 46 55 38 59 C30 55 22 48 22 38 V24 Z" fill="url(#${id}_sh)" stroke="#ffffff" stroke-width="2"/>
                    <path d="M32 38 L36.5 42.5 L45 33" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
                </g>
            </svg>
        </div>
    `;
}

export function render3DCashflowSkyline({
    months = [],
    formatCurrencyFn = (v) => `$${Math.round(v)}`
} = {}) {
    const maxVal = Math.max(
        500,
        ...months.flatMap((m) => [Number(m.income) || 0, Number(m.expense) || 0])
    );

    return `
        <div class="vc-skyline-stage">
            <div class="grid grid-cols-6 gap-1.5 sm:gap-2.5 items-end pt-2">
                ${months.map((m, idx) => {
                    const inc = Number(m.income) || 0;
                    const exp = Number(m.expense) || 0;
                    const net = inc - exp;
                    const incH = inc > 0 ? Math.max(10, Math.round((inc / maxVal) * 62)) : 5;
                    const expH = exp > 0 ? Math.max(10, Math.round((exp / maxVal) * 62)) : 5;

                    return `
                        <div class="vc-skyline-day-col ${idx === months.length - 1 ? "is-selected" : ""}" title="${escapeHtml(m.label)}: Income ${escapeHtml(formatCurrencyFn(inc))} • Expenses ${escapeHtml(formatCurrencyFn(exp))}">
                            <span class="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full ${net >= 0 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-rose-500/20 text-rose-500"}">
                                ${net >= 0 ? "+" : ""}${escapeHtml(formatCurrencyFn(net))}
                            </span>

                            <svg viewBox="0 0 76 94" class="w-full max-w-[82px] h-28 sm:h-32 overflow-visible mx-auto">
                                <polygon points="38,68 72,81 38,93 4,81" fill="${idx === months.length - 1 ? "rgba(20,184,166,0.28)" : "rgba(255,255,255,0.24)"}" stroke="${idx === months.length - 1 ? "rgba(45,212,191,0.9)" : "rgba(255,255,255,0.55)"}" stroke-width="1.3"/>
                                ${makeIsoPillar(26, 78, incH, 10.5, 5.5, "#bbf7d0", "#34d399", "#059669", idx * 55)}
                                ${makeIsoPillar(50, 78, expH, 10.5, 5.5, "#fecdd3", "#fb7185", "#e11d48", idx * 55 + 65)}
                            </svg>

                            <div class="space-y-0.5 text-center leading-tight">
                                <p class="text-[11px] font-extrabold">${escapeHtml(m.label)}</p>
                                <p class="text-[9px] font-bold text-emerald-500">+${escapeHtml(formatCurrencyFn(inc))}</p>
                                <p class="text-[9px] font-bold text-rose-500">-${escapeHtml(formatCurrencyFn(exp))}</p>
                            </div>
                        </div>
                    `;
                }).join("")}
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-3 mt-2 border-t app-border text-[10.5px] font-bold muted-text">
                <div class="flex flex-wrap items-center gap-3">
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-400"></span> Income Crystal</span>
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-rose-400"></span> Expense Pillar</span>
                </div>
                <span>Net cashflow shown above each month ✨</span>
            </div>
        </div>
    `;
}
