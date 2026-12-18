import {
  ICONS,
  appStore,
  esc,
  renderHero
} from './trip-planner.js';

/**
 * Callback Registry (Connected by main.js to keep card modules one-way & decoupled)
 */
export const spotlightHooks = {
  renderItinerary: () => {},
  syncLiveWeatherForActiveDay: () => {},
  openDayModal: () => {},
  confirmDeleteDay: () => {},
  openEventModal: () => {}
};

export function registerSpotlightHooks(overrides = {}) {
  Object.assign(spotlightHooks, overrides);
}

/**
 * Distinct Real High-Resolution Photography for 3D Parallax Carousel Cards
 * (Guaranteed to be visually different from the main page backdrop photos)
 */
export const REAL_CARD_BACKDROPS = {
  lights: 'https://images.unsplash.com/photo-1543589077-47d81606c1bf?auto=format&fit=crop&w=1200&q=85',
  desert: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=85',
  tram: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=85',
  ps_tramway: 'https://images.unsplash.com/photo-1551524559-8af4e6624178?auto=format&fit=crop&w=1200&q=85',
  xmas_lights: 'https://images.unsplash.com/photo-1512389142860-9c449e58a543?auto=format&fit=crop&w=1200&q=85',
  xmas_village: 'https://images.unsplash.com/photo-1544273677-c433136021d4?auto=format&fit=crop&w=1200&q=85',
  farm: 'https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1200&q=85',
  beach: 'https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=1200&q=85',
  canyon: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=85',
  city: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1200&q=85',
  lake: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=85',
  meadow: 'https://images.unsplash.com/photo-1472214103451-9374bd1c7985?auto=format&fit=crop&w=1200&q=85',
  autumn: 'https://images.unsplash.com/photo-1476820865390-c52aeebb9891?auto=format&fit=crop&w=1200&q=85'
};

/**
 * Curated Real High-Resolution Landscape / Forest / Travel Photography for Main Page Backdrop
 */
export const REAL_THEME_BACKDROPS = {
  lights: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1920&q=85',
  desert: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=1920&q=85',
  tram: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1920&q=85',
  ps_tramway: 'https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1920&q=85',
  xmas_lights: 'https://images.unsplash.com/photo-1482517967863-00e15c9b44be?auto=format&fit=crop&w=1920&q=85',
  xmas_village: 'https://images.unsplash.com/photo-1513297887119-d46091b24bfa?auto=format&fit=crop&w=1920&q=85',
  farm: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1920&q=85',
  beach: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1920&q=85',
  canyon: 'https://images.unsplash.com/photo-1474044159687-1ee9f3a51722?auto=format&fit=crop&w=1920&q=85',
  city: 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=1920&q=85',
  lake: 'https://images.unsplash.com/photo-1439066615861-d1af74d74000?auto=format&fit=crop&w=1920&q=85',
  meadow: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1920&q=85',
  autumn: 'https://images.unsplash.com/photo-1507041957456-9c397ce39c97?auto=format&fit=crop&w=1920&q=85'
};

/**
 * ============================================================================
 * AUTOMATIC VACATION CELEBRATION & FIREWORKS ENGINE
 * (Triggers on Page Refresh During Vacation Dates AND When Switching
 *  Destination Spotlight to Today's Matching Date)
 * ============================================================================
 */
const CELEBRATION_MONTH_MAP = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
};

const VACATION_FIREWORK_PALETTE = [
  '#fb923c', // Sunset Orange
  '#38bdf8', // Electric Sky
  '#fde047', // Warm Gold
  '#34d399', // Emerald Mint
  '#f472b6', // Rose Pink
  '#a78bfa', // Cosmic Violet
  '#f8fafc'  // Crisp Sparkle White
];

const celebratedTripIds = new Set();
let activeCelebrationCleanup = null;

function parseVacationDateToken(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  // 1. ISO date: 2026-11-27
  const isoMatch = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // 2. Month name + day (+ optional year): Nov 27 or November 27, 2026
  const monMatch = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i);
  if (monMatch) {
    const month = CELEBRATION_MONTH_MAP[monMatch[1].toLowerCase()];
    const day = Number(monMatch[2]);
    const year = monMatch[3] ? Number(monMatch[3]) : null;
    if (month && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // 3. Slash date: 11/27 or 11/27/2026
  const slashMatch = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slashMatch) {
    const month = Number(slashMatch[1]);
    const day = Number(slashMatch[2]);
    let year = slashMatch[3] ? Number(slashMatch[3]) : null;
    if (year !== null && year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  return null;
}

function buildChronologicalDates(parsedTokens, fallbackBaseYear) {
  const dates = [];
  let runningYear = fallbackBaseYear;
  let prevMonth = null;
  let prevDay = null;

  parsedTokens.forEach((tok) => {
    let yr = tok.year;
    if (yr === null) {
      if (prevMonth !== null && (tok.month < prevMonth || (tok.month === prevMonth && tok.day < prevDay))) {
        runningYear += 1;
      }
      yr = runningYear;
    } else {
      runningYear = yr;
    }
    const dt = new Date(yr, tok.month - 1, tok.day);
    if (!Number.isNaN(dt.getTime())) {
      dates.push({
        ms: dt.getTime(),
        dayRef: tok.dayRef || null
      });
      prevMonth = tok.month;
      prevDay = tok.day;
    }
  });

  return dates;
}

export function getActiveVacationStatus(trip = appStore.state, now = new Date()) {
  if (!trip || typeof trip !== 'object') return null;

  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msPerDay = 24 * 60 * 60 * 1000;

  const dayTokens = [];
  (trip.days || []).forEach((d) => {
    const tok = parseVacationDateToken(d?.shortDate) || parseVacationDateToken(d?.title);
    if (tok) {
      dayTokens.push({ ...tok, dayRef: d });
    }
  });

  const evaluateWindow = (entries) => {
    if (!entries || entries.length === 0) return null;
    const sorted = [...entries].sort((a, b) => a.ms - b.ms);
    const startMs = sorted[0].ms;
    const endMs = sorted[sorted.length - 1].ms;

    if (todayMs < startMs || todayMs > endMs) return null;

    const dayNumber = Math.round((todayMs - startMs) / msPerDay) + 1;
    const totalDays = Math.max(1, Math.round((endMs - startMs) / msPerDay) + 1);
    const matchedEntry = sorted.find((e) => e.ms === todayMs) || sorted[Math.min(dayNumber - 1, sorted.length - 1)];

    return {
      isActive: true,
      dayNumber,
      totalDays,
      isFirstDay: dayNumber === 1,
      isLastDay: dayNumber === totalDays,
      location: matchedEntry?.dayRef?.location || trip.days?.[0]?.location || '',
      tripTitle: trip.meta?.title || 'Your Vacation'
    };
  };

  if (dayTokens.length > 0) {
    const hasExplicitYear = dayTokens.some((t) => t.year !== null);
    if (hasExplicitYear) {
      const explicitYear = dayTokens.find((t) => t.year !== null).year;
      const result = evaluateWindow(buildChronologicalDates(dayTokens, explicitYear));
      if (result) return result;
    } else {
      const currentYrResult = evaluateWindow(buildChronologicalDates(dayTokens, now.getFullYear()));
      if (currentYrResult) return currentYrResult;
      const wrapYrResult = evaluateWindow(buildChronologicalDates(dayTokens, now.getFullYear() - 1));
      if (wrapYrResult) return wrapYrResult;
    }
  }

  const resEntries = [];
  (trip.reservations || []).forEach((r) => {
    if (r?.status === 'cancelled') return;
    const startTok = parseVacationDateToken(r?.startDate);
    const endTok = parseVacationDateToken(r?.endDate);
    if (startTok && startTok.year) {
      resEntries.push({ ms: new Date(startTok.year, startTok.month - 1, startTok.day).getTime(), dayRef: null });
    }
    if (endTok && endTok.year) {
      resEntries.push({ ms: new Date(endTok.year, endTok.month - 1, endTok.day).getTime(), dayRef: null });
    }
  });

  if (resEntries.length > 0) {
    return evaluateWindow(resEntries);
  }

  return null;
}

/**
 * Check Whether a Specific Destination Spotlight Day Matches Today's Local Date
 */
export function getSpotlightTodayStatus(day, trip = appStore.state, now = new Date()) {
  if (!day || !trip) return null;

  const targetTok = parseVacationDateToken(day.shortDate) || parseVacationDateToken(day.title);
  if (!targetTok) return null;

  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth() + 1;
  const todayDate = now.getDate();

  if (targetTok.month !== todayMonth || targetTok.day !== todayDate) {
    return null;
  }

  if (targetTok.year !== null && targetTok.year !== todayYear) {
    return null;
  }

  const dayTokens = [];
  (trip.days || []).forEach((d) => {
    const tok = parseVacationDateToken(d?.shortDate) || parseVacationDateToken(d?.title);
    if (tok) dayTokens.push({ ...tok, dayRef: d });
  });

  const todayMs = new Date(todayYear, todayMonth - 1, todayDate).getTime();
  const explicitTok = dayTokens.find((t) => t.year !== null);
  if (explicitTok) {
    const resolved = buildChronologicalDates(dayTokens, explicitTok.year);
    const matched = resolved.find((entry) => entry.dayRef?.id === day.id);
    if (matched && matched.ms !== todayMs) {
      return null;
    }
  }

  const daysList = Array.isArray(trip.days) ? trip.days : [];
  const totalDays = Math.max(1, daysList.length);
  const dayIdx = daysList.findIndex((d) => d.id === day.id);
  const dayNumber = dayIdx >= 0 ? dayIdx + 1 : 1;

  return {
    isActive: true,
    dayNumber,
    totalDays,
    isFirstDay: dayNumber === 1,
    isLastDay: dayNumber === totalDays,
    location: day.location || '',
    tripTitle: trip.meta?.title || 'Your Vacation'
  };
}

function cleanupVacationCelebration() {
  if (typeof activeCelebrationCleanup === 'function') {
    const fn = activeCelebrationCleanup;
    activeCelebrationCleanup = null;
    fn();
  }
}

function launchVacationFireworks(status) {
  cleanupVacationCelebration();

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const timers = [];
  let rafId = null;

  // 1. Auto-Fading Frosted Celebration Banner (Non-blocking)
  const banner = document.createElement('div');
  banner.className = 'vacation-celebration-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');

  const headline = status.totalDays > 1
    ? (status.isFirstDay
        ? `Happy Vacation! · Day 1 of ${status.totalDays}`
        : status.isLastDay
          ? `Final Vacation Day · Day ${status.dayNumber} of ${status.totalDays}`
          : `Vacation Day ${status.dayNumber} of ${status.totalDays}`)
    : 'Happy Vacation Day!';

  const subline = status.location
    ? `Enjoy every moment in ${status.location}`
    : `Enjoy ${status.tripTitle}`;

  banner.innerHTML = `
    <span class="vacation-celebration-sparkle">${ICONS.highlight}</span>
    <div class="min-w-0 text-left">
      <div class="text-xs sm:text-sm font-bold tracking-tight bg-gradient-to-r from-orange-200 via-white to-sky-200 bg-clip-text text-transparent truncate">
        ${esc(headline)}
      </div>
      <div class="text-[11px] text-white/75 truncate">${esc(subline)}</div>
    </div>
  `;
  document.body.appendChild(banner);

  let canvas = null;
  let onResize = null;

  if (!prefersReducedMotion) {
    // 2. Full-Screen Non-Blocking HTML5 Canvas Fireworks Show
    canvas = document.createElement('canvas');
    canvas.className = 'vacation-fireworks-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();
    onResize = resizeCanvas;
    window.addEventListener('resize', onResize);

    const rockets = [];
    const particles = [];

    const spawnRocket = (xRatio = null) => {
      const startX = xRatio !== null
        ? width * xRatio
        : width * (0.16 + Math.random() * 0.68);
      const targetY = height * (0.14 + Math.random() * 0.32);
      const color = VACATION_FIREWORK_PALETTE[Math.floor(Math.random() * VACATION_FIREWORK_PALETTE.length)];
      const secondary = VACATION_FIREWORK_PALETTE[Math.floor(Math.random() * VACATION_FIREWORK_PALETTE.length)];

      rockets.push({
        x: startX,
        y: height + 10,
        vx: (Math.random() - 0.5) * 1.9,
        vy: -(9.5 + Math.random() * 4.2),
        targetY,
        color,
        secondary,
        trail: []
      });
    };

    const explodeRocket = (rocket) => {
      const isRing = Math.random() < 0.35;
      const count = isRing ? 38 : 48 + Math.floor(Math.random() * 18);

      for (let i = 0; i < count; i++) {
        const angle = isRing
          ? (Math.PI * 2 * i) / count
          : Math.random() * Math.PI * 2;
        const speed = isRing
          ? 3.2 + Math.random() * 1.1
          : 1.4 + Math.random() * 5.2;

        particles.push({
          x: rocket.x,
          y: rocket.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: i % 3 === 0 ? rocket.secondary : rocket.color,
          alpha: 1,
          decay: 0.012 + Math.random() * 0.011,
          size: 1.8 + Math.random() * 2.2,
          twinkle: Math.random() < 0.45
        });
      }
    };

    const launchPlan = [
      { delay: 80, x: 0.28 },
      { delay: 240, x: 0.72 },
      { delay: 440, x: 0.50 },
      { delay: 980, x: null },
      { delay: 1480, x: null },
      { delay: 2050, x: null },
      { delay: 2620, x: null },
      { delay: 3250, x: null },
      { delay: 3850, x: 0.26 },
      { delay: 4050, x: 0.52 },
      { delay: 4220, x: 0.76 }
    ];

    launchPlan.forEach((item) => {
      timers.push(setTimeout(() => spawnRocket(item.x), item.delay));
    });

    const tick = () => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 7) r.trail.shift();

        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.14;

        ctx.beginPath();
        for (let t = 0; t < r.trail.length; t++) {
          const pt = r.trail[t];
          if (t === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.8) {
          explodeRocket(r);
          rockets.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.065;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        const flicker = p.twinkle ? (0.6 + Math.random() * 0.4) : 1;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha * flicker));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  }

  // Graceful Auto-Exit Timers
  timers.push(setTimeout(() => {
    banner.classList.add('is-leaving');
  }, 5400));

  timers.push(setTimeout(() => {
    if (canvas) canvas.classList.add('is-fading');
  }, 5900));

  timers.push(setTimeout(() => {
    cleanupVacationCelebration();
  }, 6900));

  activeCelebrationCleanup = () => {
    timers.forEach((t) => clearTimeout(t));
    if (rafId !== null) cancelAnimationFrame(rafId);
    if (onResize) window.removeEventListener('resize', onResize);
    canvas?.remove();
    banner?.remove();
  };
}

/**
 * Automatically Celebrate Whenever Today Falls Within the Active Trip's Start-to-End Dates
 */
export function checkAndCelebrateVacation({ resetTripGuard = false } = {}) {
  const trip = appStore.state;
  if (!trip?.id) return false;

  if (resetTripGuard) {
    celebratedTripIds.delete(trip.id);
  }

  if (celebratedTripIds.has(trip.id)) return false;

  const status = getActiveVacationStatus(trip);
  if (!status?.isActive) return false;

  celebratedTripIds.add(trip.id);
  launchVacationFireworks(status);
  return true;
}

/**
 * Automatically Celebrate When Switching Destination Spotlight to Today's Matching Date
 */
export function celebrateIfSpotlightMatchesToday(day = appStore.state.days[appStore.activeCarouselIndex]) {
  const status = getSpotlightTodayStatus(day, appStore.state);
  if (!status?.isActive) return false;

  launchVacationFireworks(status);
  return true;
}

/**
 * ============================================================================
 * LOCATION-AWARE DESTINATION PHOTO & BACKDROP CROSSFADE ENGINE
 * ============================================================================
 */
const cardPhotoCache = new Map();
const locationPhotoCache = new Map();
let backdropRequestId = 0;
let activeBgSlot = 'A';

export function resolveSceneForDay(day) {
  if (!day) return 'desert';
  const validScenes = [
    'lights', 'desert', 'tram', 'ps_tramway', 'xmas_lights', 'xmas_village',
    'farm', 'beach', 'canyon', 'city', 'lake', 'meadow', 'autumn', 'custom'
  ];
  if (day.scene && validScenes.includes(day.scene)) {
    return day.scene;
  }
  const loc = (day.location || '').toLowerCase();
  if (/beach|ocean|coast|malibu|santa monica|san diego|laguna|hawaii|maui/.test(loc)) return 'beach';
  if (/lake|tahoe|mirror|pond|river/.test(loc)) return 'lake';
  if (/canyon|sedona|utah|zion|grand|mesa/.test(loc)) return 'canyon';
  if (/autumn|fall|vermont|foliage/.test(loc)) return 'autumn';
  if (/forest|woods|valley|pine|big bear|yosemite|sequoia|cherry/.test(loc)) return 'farm';
  if (/palm springs|tramway|san jacinto/.test(loc)) return 'ps_tramway';
  if (/mountain|alpine|springs|tram|peak|snow|aspen|mammoth/.test(loc)) return 'tram';
  if (/desert|oasis|joshua|phoenix|vegas/.test(loc)) return 'desert';
  if (/city|downtown|tokyo|new york|york|angeles|francisco/.test(loc)) return 'city';
  return 'lights';
}

export function applyBackdropPhoto(url) {
  if (!url || url === appStore.currentBackdropUrl) return;
  const imgA = document.getElementById('bgPhotoA');
  const imgB = document.getElementById('bgPhotoB');
  if (!imgA || !imgB) return;

  const nextSlot = activeBgSlot === 'A' ? 'B' : 'A';
  const incoming = nextSlot === 'A' ? imgA : imgB;
  const outgoing = nextSlot === 'A' ? imgB : imgA;

  const preloader = new Image();
  preloader.onload = () => {
    incoming.src = url;
    incoming.classList.remove('opacity-0');
    incoming.classList.add('opacity-100');
    outgoing.classList.remove('opacity-100');
    outgoing.classList.add('opacity-0');
    activeBgSlot = nextSlot;
    appStore.currentBackdropUrl = url;
  };
  preloader.onerror = () => {
    // Keep current backdrop if remote URL fails
  };
  preloader.src = url;
}

export async function fetchRealDestinationPhoto(query, excludeUrl = '') {
  if (!query) return null;
  const cacheKey = `${query.toLowerCase()}|${excludeUrl}`;
  if (locationPhotoCache.has(cacheKey)) return locationPhotoCache.get(cacheKey);
  try {
    const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=pageimages&pithumbsize=1600&format=json&origin=*`;
    const res = await fetch(apiUrl);
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    for (const p of pages) {
      const src = p?.thumbnail?.source;
      const w = p?.thumbnail?.width || 0;
      const h = p?.thumbnail?.height || 0;
      if (src && src !== excludeUrl && w >= 600 && w >= h) {
        locationPhotoCache.set(cacheKey, src);
        return src;
      }
    }
  } catch (err) {
    // Fallback to curated real photography silently
  }
  return null;
}

export function getCardPhotoUrl(day) {
  if (day?.scene === 'custom' && (day?.customCardUrl || day?.customBgUrl)) {
    return day.customCardUrl || day.customBgUrl;
  }
  if (day?.resolvedCardPhoto) return day.resolvedCardPhoto;
  const themeKey = resolveSceneForDay(day);
  return REAL_CARD_BACKDROPS[themeKey] || REAL_CARD_BACKDROPS.desert;
}

export async function prefetchCardPhotoForDay(day) {
  if (!day) return;
  const themeKey = resolveSceneForDay(day);

  if (themeKey === 'custom') {
    day.resolvedCardPhoto = day.customCardUrl || day.customBgUrl || REAL_CARD_BACKDROPS.desert;
    return;
  }

  if (themeKey === 'ps_tramway') {
    const bgExclude = day.resolvedBgPhoto || appStore.currentBackdropUrl || '';
    const fetched = await fetchRealDestinationPhoto('Palm Springs Aerial Tramway gondola', bgExclude);
    day.resolvedCardPhoto = (fetched && fetched !== bgExclude) ? fetched : REAL_CARD_BACKDROPS.ps_tramway;
    return;
  }

  if (day.useScenePreset) {
    day.resolvedCardPhoto = REAL_CARD_BACKDROPS[themeKey] || REAL_CARD_BACKDROPS.desert;
    return;
  }

  const query = (day.cardLandmark || `${day.locationFullName || day.location || ''} attractions`).trim();
  const cacheKey = query.toLowerCase();
  const fallback = REAL_CARD_BACKDROPS[themeKey] || REAL_CARD_BACKDROPS.desert;
  const bgExclude = day.resolvedBgPhoto || appStore.currentBackdropUrl || REAL_THEME_BACKDROPS[themeKey] || '';

  if (cardPhotoCache.has(cacheKey)) {
    const cached = cardPhotoCache.get(cacheKey);
    day.resolvedCardPhoto = (cached && cached !== bgExclude) ? cached : fallback;
    return;
  }

  const fetched = await fetchRealDestinationPhoto(query, bgExclude);
  const finalUrl = (fetched && fetched !== bgExclude && fetched !== REAL_THEME_BACKDROPS[themeKey]) ? fetched : fallback;
  cardPhotoCache.set(cacheKey, finalUrl);
  day.resolvedCardPhoto = finalUrl;
}

export async function prefetchAllCardPhotos() {
  await Promise.all(appStore.state.days.map((d) => prefetchCardPhotoForDay(d)));
  renderCarousel();
}

export async function updateBackdropForDay(day) {
  const reqId = ++backdropRequestId;
  const themeKey = resolveSceneForDay(day);

  if (themeKey === 'custom' && (day?.customBgUrl || day?.customCardUrl)) {
    const customUrl = day.customBgUrl || day.customCardUrl;
    day.resolvedBgPhoto = customUrl;
    applyBackdropPhoto(customUrl);
    return;
  }

  const fallbackPhoto = REAL_THEME_BACKDROPS[themeKey] || REAL_THEME_BACKDROPS.farm;

  if (themeKey === 'ps_tramway') {
    if (!appStore.currentBackdropUrl) applyBackdropPhoto(fallbackPhoto);
    const realTramPhoto = await fetchRealDestinationPhoto('Palm Springs Aerial Tramway');
    if (reqId !== backdropRequestId) return;
    const chosenBg = realTramPhoto || fallbackPhoto;
    if (day) {
      day.resolvedBgPhoto = chosenBg;
      if (day.resolvedCardPhoto === chosenBg) {
        day.resolvedCardPhoto = REAL_CARD_BACKDROPS.ps_tramway;
        renderCarousel();
      }
    }
    applyBackdropPhoto(chosenBg);
    return;
  }

  if (day?.useScenePreset && REAL_THEME_BACKDROPS[themeKey]) {
    day.resolvedBgPhoto = fallbackPhoto;
    applyBackdropPhoto(fallbackPhoto);
    return;
  }

  if (!appStore.currentBackdropUrl) {
    applyBackdropPhoto(fallbackPhoto);
  }

  const searchTerm = (day?.landmark || day?.locationFullName || day?.location || '').trim();
  if (!searchTerm) {
    if (day) day.resolvedBgPhoto = fallbackPhoto;
    applyBackdropPhoto(fallbackPhoto);
    return;
  }

  const realLocationPhoto = await fetchRealDestinationPhoto(searchTerm);
  if (reqId !== backdropRequestId) return;
  const chosenBg = realLocationPhoto || fallbackPhoto;
  if (day) {
    day.resolvedBgPhoto = chosenBg;
    if (day.resolvedCardPhoto === chosenBg) {
      day.resolvedCardPhoto = REAL_CARD_BACKDROPS[themeKey] || REAL_CARD_BACKDROPS.desert;
      renderCarousel();
    }
  }
  applyBackdropPhoto(chosenBg);
}

/**
 * ============================================================================
 * FORECAST DAY STRIP & 3D PARALLAX SPOTLIGHT CAROUSEL
 * ============================================================================
 */
export function renderForecastStrip() {
  const strip = document.getElementById('forecastStrip');
  if (!strip) return;

  const dayCards = appStore.state.days.map((day, idx) => {
    const isActive = idx === appStore.activeCarouselIndex;
    return `
      <button
        type="button"
        data-strip-idx="${idx}"
        title="${esc(day.locationFullName || day.location || '')}"
        class="group relative rounded-2xl p-3.5 text-left transition-all duration-300 backdrop-blur-2xl border cursor-pointer ${
          isActive
            ? 'bg-white/20 border-white/40 shadow-[0_12px_36px_rgba(0,0,0,0.35)] scale-[1.02]'
            : 'bg-white/10 hover:bg-white/16 border-white/15 hover:border-white/30'
        }"
      >
        <div class="flex items-center justify-between gap-1">
          <span class="text-lg sm:text-xl font-semibold text-white tabular-nums">${esc(day.temp || '72°F')}</span>
          <span class="w-2 h-2 rounded-full ${isActive ? 'bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.9)]' : 'bg-white/25'}"></span>
        </div>
        <div class="mt-2.5">
          <div class="text-xs font-bold tracking-wider uppercase text-white/95">${esc(day.shortDay || `DAY ${idx + 1}`)}</div>
          <div class="text-[11px] text-white/65 truncate">${esc(day.location || day.shortDate || '')}</div>
        </div>
      </button>
    `;
  }).join('');

  const metaCards = [
    { label: 'TRIP LENGTH', value: appStore.state.meta.tripLength, sub: 'California' },
    { label: 'DEPARTURE', value: appStore.state.meta.firstDeparture, sub: 'First Leg' },
    { label: 'HOTEL PLAN', value: appStore.state.meta.hotelPlan, sub: '2 Stays' }
  ].map((m) => `
    <div class="rounded-2xl p-3.5 bg-black/25 backdrop-blur-2xl border border-white/10 flex flex-col justify-between">
      <div class="text-[10px] font-bold uppercase tracking-wider text-white/50">${esc(m.label)}</div>
      <div class="mt-2">
        <div class="text-xs sm:text-sm font-semibold text-white truncate">${esc(m.value)}</div>
        <div class="text-[11px] text-white/55 truncate">${esc(m.sub)}</div>
      </div>
    </div>
  `).join('');

  strip.innerHTML = dayCards + metaCards;
  strip.querySelectorAll('[data-strip-idx]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveCarouselIndex(Number(btn.dataset.stripIdx)));
  });
}

export function setActiveCarouselIndex(nextIdx) {
  if (appStore.state.days.length === 0) return;
  const prevIdx = appStore.activeCarouselIndex;
  const resolvedIdx = (nextIdx + appStore.state.days.length) % appStore.state.days.length;
  appStore.activeCarouselIndex = resolvedIdx;
  const activeDay = appStore.state.days[resolvedIdx];
  updateBackdropForDay(activeDay);
  renderHero();
  renderForecastStrip();
  renderCarousel();
  spotlightHooks.renderItinerary();
  spotlightHooks.syncLiveWeatherForActiveDay();

  if (resolvedIdx !== prevIdx && activeDay) {
    celebrateIfSpotlightMatchesToday(activeDay);
  }
}

export function renderCarousel() {
  const track = document.getElementById('carouselTrack');
  const dots = document.getElementById('carouselDots');
  const counter = document.getElementById('carouselCounter');
  if (!track || !dots || !counter) return;

  if (appStore.state.days.length === 0) {
    track.dataset.dayIds = '';
    track.innerHTML = `<div class="rounded-3xl bg-white/10 backdrop-blur-2xl border border-white/15 px-8 py-12 text-sm text-white/75">No days yet. Click "Add Day" above.</div>`;
    dots.innerHTML = '';
    counter.textContent = '0 / 0';
    return;
  }

  if (appStore.activeCarouselIndex >= appStore.state.days.length) appStore.activeCarouselIndex = 0;
  counter.textContent = `${appStore.activeCarouselIndex + 1} / ${appStore.state.days.length}`;

  const total = appStore.state.days.length;
  const vw = window.innerWidth;
  const isMobile = vw < 640;
  const canHoverTilt = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const nextDayIds = appStore.state.days.map((d) => d.id).join('|');
  const needsRebuild = track.dataset.dayIds !== nextDayIds;

  if (needsRebuild) {
    track.dataset.dayIds = nextDayIds;
    track.innerHTML = appStore.state.days.map((day, idx) => `
      <div
        data-carousel-card="${idx}"
        data-day-id="${esc(day.id)}"
        data-is-center="0"
        class="group absolute w-[min(84vw,300px)] sm:w-[440px] h-[285px] sm:h-[330px] rounded-[28px] overflow-hidden border border-white/25 bg-[#12141c] shadow-[0_25px_70px_rgba(0,0,0,0.65)] transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] will-change-transform"
      >
        <div data-parallax-bg class="absolute -inset-4 transition-transform duration-300 ease-out pointer-events-none">
          <img
            data-card-photo
            src="${esc(getCardPhotoUrl(day))}"
            alt="${esc(day.location || day.title)}"
            onerror="this.onerror=null;this.src='https://placehold.co/900x600/181920/ffffff?text=${encodeURIComponent(day.location || 'Destination')}';"
            class="w-full h-full object-cover object-center"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20"></div>
        </div>

        <div data-glare class="absolute inset-0 pointer-events-none opacity-0 transition-opacity duration-300" style="background: radial-gradient(circle at 50% 50%, rgba(255,255,255,0.28), transparent 60%);"></div>

        <div data-parallax-fg class="relative z-10 h-full p-5 sm:p-7 flex flex-col justify-between transition-transform duration-300 ease-out">
          <div class="flex items-start justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span data-card-badge class="px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-black/45 border border-white/20 backdrop-blur-xl text-white">
                ${esc(day.shortDay || `Day ${idx + 1}`)} · ${esc(day.shortDate || '')}
              </span>
              <span data-card-temp class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/15 border border-white/20 backdrop-blur-xl text-orange-100">
                ${esc(day.temp || '72°F')}
              </span>
            </div>

            <div class="flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200 shrink-0">
              <button type="button" data-card-edit="${esc(day.id)}" title="Edit Day" class="w-8 h-8 rounded-full bg-black/50 hover:bg-white/25 border border-white/20 backdrop-blur-xl flex items-center justify-center text-white transition-colors cursor-pointer">
                ${ICONS.edit}
              </button>
              <button type="button" data-card-delete="${esc(day.id)}" title="Delete Day" class="w-8 h-8 rounded-full bg-rose-600/80 hover:bg-rose-500 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer">
                ${ICONS.trash}
              </button>
            </div>
          </div>

          <div class="space-y-2.5">
            <div>
              <div data-card-location class="text-[11px] font-semibold uppercase tracking-widest text-sky-300">${esc(day.location || 'California')}</div>
              <h3 data-card-title class="text-lg sm:text-2xl font-bold text-white tracking-tight leading-snug drop-shadow">${esc(day.title)}</h3>
              <p data-card-subtitle class="text-xs sm:text-sm text-white/80 line-clamp-2 mt-0.5">${esc(day.subtitle)}</p>
            </div>

            <div class="pt-2.5 border-t border-white/15 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs text-white/85 min-w-0">
                <span data-card-tag class="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/15 text-[11px] font-medium truncate">${esc(day.tag || 'Itinerary')}</span>
                <span data-card-stops class="text-white/60 shrink-0">${day.events.length} stops</span>
              </div>
              <button type="button" data-card-add-stop="${esc(day.id)}" class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 hover:bg-sky-500/35 border border-white/25 text-xs font-semibold text-white transition-all duration-200 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer shrink-0">
                ${ICONS.plus}
                <span>Stop</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `).join('');

    track.querySelectorAll('[data-carousel-card]').forEach((card) => {
      const bg = card.querySelector('[data-parallax-bg]');
      const fg = card.querySelector('[data-parallax-fg]');
      const glare = card.querySelector('[data-glare]');

      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        if (card.dataset.isCenter !== '1') {
          setActiveCarouselIndex(Number(card.dataset.carouselCard));
        }
      });

      card.addEventListener('mousemove', (e) => {
        if (!canHoverTilt || card.dataset.isCenter !== '1') return;
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const tiltX = (0.5 - py) * 14;
        const tiltY = (px - 0.5) * 16;

        card.style.transition = 'transform 0.08s ease-out';
        card.style.transform = `translate3d(0px, 0, 46px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(1.02)`;
        if (bg) bg.style.transform = `translate3d(${(px - 0.5) * -18}px, ${(py - 0.5) * -14}px, 0) scale(1.06)`;
        if (fg) fg.style.transform = `translate3d(${(px - 0.5) * 10}px, ${(py - 0.5) * 8}px, 28px)`;
        if (glare) {
          glare.style.opacity = '1';
          glare.style.background = `radial-gradient(circle at ${px * 100}% ${py * 100}%, rgba(255,255,255,0.28), transparent 58%)`;
        }
      });

      card.addEventListener('mouseleave', () => {
        if (!canHoverTilt || card.dataset.isCenter !== '1') return;
        card.style.transition = 'transform 0.45s cubic-bezier(0.22,1,0.36,1)';
        card.style.transform = `translate3d(0px, 0, 40px) rotateX(0deg) rotateY(0deg) scale(1)`;
        if (bg) bg.style.transform = `translate3d(0,0,0) scale(1)`;
        if (fg) fg.style.transform = `translate3d(0,0,0)`;
        if (glare) glare.style.opacity = '0';
      });
    });

    track.querySelectorAll('[data-card-edit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        spotlightHooks.openDayModal(btn.dataset.cardEdit);
      });
    });
    track.querySelectorAll('[data-card-delete]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        spotlightHooks.confirmDeleteDay(btn.dataset.cardDelete);
      });
    });
    track.querySelectorAll('[data-card-add-stop]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        spotlightHooks.openEventModal(btn.dataset.cardAddStop, null);
      });
    });
  }

  const mobileStepX = Math.round(Math.min(220, Math.max(150, vw * 0.56)));

  track.querySelectorAll('[data-carousel-card]').forEach((card, idx) => {
    const day = appStore.state.days[idx];
    if (!day) return;

    let offset = idx - appStore.activeCarouselIndex;
    if (offset > total / 2) offset -= total;
    if (offset < -total / 2) offset += total;

    const absOff = Math.abs(offset);
    const isCenter = offset === 0;
    const isHidden = absOff > 1;
    const xShift = offset * (isMobile ? mobileStepX : 340);
    const zShift = isCenter ? (isMobile ? 20 : 40) : (isMobile ? -120 * absOff : -150 * absOff);
    const rotY = offset * (isMobile ? -14 : -26);
    const scale = isCenter ? 1 : Math.max(0.76, 1 - absOff * 0.14);
    const opacity = isHidden ? 0 : (isCenter ? 1 : 0.62);
    const zIndex = 30 - absOff * 10;

    card.dataset.carouselCard = String(idx);
    card.dataset.isCenter = isCenter ? '1' : '0';

    card.style.transition = '';
    card.style.transform = `translate3d(${xShift}px, 0, ${zShift}px) rotateY(${rotY}deg) scale(${scale})`;
    card.style.opacity = String(opacity);
    card.style.visibility = isHidden ? 'hidden' : 'visible';
    card.style.zIndex = String(zIndex);
    card.style.pointerEvents = isHidden ? 'none' : 'auto';

    card.classList.toggle('ring-1', isCenter);
    card.classList.toggle('ring-white/30', isCenter);
    card.classList.toggle('cursor-pointer', !isCenter);
    card.classList.toggle('hover:opacity-90', !isCenter);

    if (!isCenter) {
      const bg = card.querySelector('[data-parallax-bg]');
      const fg = card.querySelector('[data-parallax-fg]');
      const glare = card.querySelector('[data-glare]');
      if (bg) bg.style.transform = `translate3d(0,0,0) scale(1)`;
      if (fg) fg.style.transform = `translate3d(0,0,0)`;
      if (glare) glare.style.opacity = '0';
    }

    const photoEl = card.querySelector('[data-card-photo]');
    const nextPhoto = getCardPhotoUrl(day);
    if (photoEl && photoEl.getAttribute('src') !== nextPhoto) {
      photoEl.setAttribute('src', nextPhoto);
    }
    const badgeEl = card.querySelector('[data-card-badge]');
    if (badgeEl) badgeEl.textContent = `${day.shortDay || `Day ${idx + 1}`} · ${day.shortDate || ''}`;
    const tempEl = card.querySelector('[data-card-temp]');
    if (tempEl) tempEl.textContent = day.temp || '72°F';
    const locEl = card.querySelector('[data-card-location]');
    if (locEl) locEl.textContent = day.location || 'California';
    const titleEl = card.querySelector('[data-card-title]');
    if (titleEl) titleEl.textContent = day.title;
    const subEl = card.querySelector('[data-card-subtitle]');
    if (subEl) subEl.textContent = day.subtitle;
    const tagEl = card.querySelector('[data-card-tag]');
    if (tagEl) tagEl.textContent = day.tag || 'Itinerary';
    const stopsEl = card.querySelector('[data-card-stops]');
    if (stopsEl) stopsEl.textContent = `${day.events.length} stops`;
  });

  dots.innerHTML = appStore.state.days.map((d, idx) => `
    <button type="button" data-dot-idx="${idx}" aria-label="Go to Day ${idx + 1}" class="h-2 rounded-full transition-all duration-300 cursor-pointer ${
      idx === appStore.activeCarouselIndex ? 'w-8 bg-gradient-to-r from-orange-400 to-sky-400' : 'w-2 bg-white/25 hover:bg-white/50'
    }"></button>
  `).join('');

  dots.querySelectorAll('[data-dot-idx]').forEach((dot) => {
    dot.addEventListener('click', () => setActiveCarouselIndex(Number(dot.dataset.dotIdx)));
  });
}