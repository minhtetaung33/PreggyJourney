import {
  ICONS,
  appStore,
  plannerHooks,
  esc,
  getCategoryMeta,
  normalizeTripStage,
  renderTripStageBadgeHtml,
  switchToTrip
} from './trip-planner.js';

import {
  isAppCurrentlyLocked
} from './trip-security.js';

import {
  REAL_CARD_BACKDROPS,
  REAL_THEME_BACKDROPS,
  resolveSceneForDay,
  getCardPhotoUrl,
  setActiveCarouselIndex
} from './trip-spotlight.js';

import {
  getAnimatedWeatherSvg,
  weatherCodeToMeta,
  setWeatherPanelExpanded
} from './trip-weather.js';

import {
  RESERVATION_STATUS_META,
  formatBookingDateTime
} from './trip-booki.js';

import {
  getReadinessStats
} from './trip-checklist.js';

import {
  getBudgetAnalytics,
  formatMoney,
  renderTravelerAvatarHtml
} from './trip-budget-estimator.js';

import {
  analyzeTripTimeline,
  formatDistance,
  formatDuration,
  resolveCachedCoords
} from './trip-timeline-engine.js';

/**
 * ============================================================================
 * INTERNAL DASHBOARD STATE (Attraction Slideshow, Destinations Map & Search)
 * ============================================================================
 */
const attractionGalleryCache = new Map();
const pendingGalleryFetches = new Map();

const dashState = {
  activeDaySignature: '',
  slides: [],
  slideIndex: 0,
  autoPlay: true,
  slideTimer: null,
  activeHeroImgSlot: 'A',
  currentHeroSrc: '',
  eventsBound: false,
  weatherSectionOpen: false, // Always starts hidden; opens at the top when user clicks "7-Day"
  mobileSearchOpen: false,   // Mobile-only icon toggle state for the floating search bar
  mapMode: 'trip',           // 'trip' (Active Trip) | 'visited' (Places I've Been across all saved trips)
  selectedVisitedKey: '',    // Active pin key in "Visited" mode
  lastTripStats: null        // Cached tripStats for instant map mode toggling
};

/**
 * Mobile-Only Search Drawer Toggle & Global Search Close Helper
 */
function setMobileSearchOpen(open, { focus = false } = {}) {
  dashState.mobileSearchOpen = Boolean(open);
  const box = document.getElementById('globalSearchBox');
  const toggleBtn = document.getElementById('globalSearchToggleBtn');
  const input = document.getElementById('globalSearchInput');
  const resultsBox = document.getElementById('globalSearchResults');

  if (box) {
    box.classList.toggle('is-mobile-open', dashState.mobileSearchOpen);
  }

  if (toggleBtn) {
    toggleBtn.classList.toggle('is-active', dashState.mobileSearchOpen);
    toggleBtn.setAttribute('aria-expanded', String(dashState.mobileSearchOpen));
  }

  if (dashState.mobileSearchOpen && focus && input) {
    requestAnimationFrame(() => {
      input.focus();
      if (input.value.trim()) {
        runGlobalSearch(input.value);
      }
    });
  } else if (!dashState.mobileSearchOpen) {
    resultsBox?.classList.add('hidden');
  }
}

export function closeGlobalSearch() {
  setMobileSearchOpen(false);
  document.getElementById('globalSearchResults')?.classList.add('hidden');
}

/**
 * Show or Hide the Top 7-Day Forecast Drawer on Dashboard
 */
export function setDashWeatherOpen(open, { scrollIntoView = false } = {}) {
  dashState.weatherSectionOpen = Boolean(open);
  const sec = document.getElementById('weatherForecastSection');
  const topHideBtn = document.getElementById('toggleWeatherForecastBtn');
  const toggleBtn = document.getElementById('dashToggleWeatherDrawerBtn');

  if (sec) {
    sec.classList.toggle('hidden', !dashState.weatherSectionOpen);
  }

  if (dashState.weatherSectionOpen) {
    setWeatherPanelExpanded(true);
    if (scrollIntoView && sec) {
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  if (topHideBtn) {
    topHideBtn.setAttribute('aria-expanded', String(dashState.weatherSectionOpen));
  }

  if (toggleBtn) {
    toggleBtn.textContent = dashState.weatherSectionOpen ? 'Hide 7-Day' : '7-Day';
    toggleBtn.className = dashState.weatherSectionOpen
      ? 'px-2.5 py-0.5 rounded-full bg-sky-500/32 hover:bg-sky-500/45 border border-sky-300/60 text-[10px] font-bold text-white shadow-sm transition-all cursor-pointer shrink-0'
      : 'px-2.5 py-0.5 rounded-full bg-white/12 hover:bg-sky-500/30 border border-white/18 text-[10px] font-bold text-sky-200 transition-all cursor-pointer shrink-0';
  }
}

/**
 * ============================================================================
 * 0. LIVE MOVING HERO TEXT TICKER & ANIMATED TRIP STAGE BADGE (Mobile + Desktop)
 * ============================================================================
 */
function syncHeroLiveTicker(viewportId, trackId, rawText, { pxPerSec = 44, minSec = 9, force = false } = {}) {
  const viewport = document.getElementById(viewportId);
  const track = document.getElementById(trackId);
  if (!viewport || !track) return;

  const text = String(rawText || '').trim();
  const vw = Math.round(viewport.clientWidth || 0);

  if (vw <= 0) {
    track.textContent = text;
    track.dataset.tickerDirty = '1';
    return;
  }

  const unchanged =
    !force &&
    track.dataset.tickerDirty !== '1' &&
    track.dataset.tickerText === text &&
    Number(track.dataset.tickerWidth) === vw;

  if (unchanged) return;

  viewport.classList.remove('is-scrolling', 'is-paused');
  track.style.removeProperty('--ticker-duration');
  track.textContent = text;

  const singleWidth = Math.ceil(track.getBoundingClientRect().width || track.scrollWidth || 0);

  if (text && singleWidth > vw + 2) {
    const unitHtml = `<span class="hero-ticker-item">${esc(text)}<span class="hero-ticker-sep" aria-hidden="true">✦</span></span>`;
    const dupHtml = `<span class="hero-ticker-item" aria-hidden="true">${esc(text)}<span class="hero-ticker-sep">✦</span></span>`;
    track.innerHTML = unitHtml + dupHtml;

    const halfWidth = (track.scrollWidth || singleWidth * 2) / 2;
    const durationSec = Math.max(minSec, Math.min(48, halfWidth / pxPerSec));
    track.style.setProperty('--ticker-duration', `${durationSec.toFixed(2)}s`);
    viewport.classList.add('is-scrolling');
  }

  track.dataset.tickerText = text;
  track.dataset.tickerWidth = String(vw);
  track.dataset.tickerDirty = '0';
}

export function refreshHeroLiveTickers({ force = false } = {}) {
  const meta = appStore.state?.meta;
  if (!meta) return;

  syncHeroLiveTicker('heroTitleViewport', 'heroTitle', meta.title || '', {
    pxPerSec: 40,
    minSec: 10,
    force
  });
  syncHeroLiveTicker('heroSubtitleViewport', 'heroSubtitle', meta.subtitle || '', {
    pxPerSec: 46,
    minSec: 12,
    force
  });
}

function renderDashHeroStageBadge() {
  const wrap = document.getElementById('dashHeroStageBadge');
  if (!wrap || !appStore.state) return;

  const stageKey = normalizeTripStage(appStore.state.stage);
  if (wrap.dataset.stage !== stageKey) {
    wrap.dataset.stage = stageKey;
    wrap.innerHTML = renderTripStageBadgeHtml(stageKey, {
      size: 'sm',
      extraClass: 'cursor-pointer hover:brightness-110'
    });
    wrap.title = 'Trip stage · Click to view or change stage in My Trips';
  }
}

/**
 * ============================================================================
 * 1. AUTOMATIC ATTRACTION PHOTO GALLERY & SLIDESHOW ENGINE (100% Free)
 * ============================================================================
 */
function buildInstantSlidesForDay(day) {
  if (!day) return [];
  const sceneKey = resolveSceneForDay(day);
  const slides = [];
  const seen = new Set();

  const pushSlide = (url, caption) => {
    const clean = String(url || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    slides.push({ url: clean, caption: caption || day.location || 'Destination' });
  };

  if (day.scene === 'custom') {
    if (day.customCardUrl) pushSlide(day.customCardUrl, day.location || day.title);
    if (day.customBgUrl) pushSlide(day.customBgUrl, day.subtitle || day.location || 'Custom Backdrop');
  }

  pushSlide(getCardPhotoUrl(day), day.cardLandmark || day.location || day.title);

  const bgUrl = day.resolvedBgPhoto || REAL_THEME_BACKDROPS[sceneKey];
  if (bgUrl) {
    pushSlide(bgUrl, day.location || day.subtitle || 'Scenic View');
  }

  const cardFallback = REAL_CARD_BACKDROPS[sceneKey];
  if (cardFallback) {
    pushSlide(cardFallback, day.subtitle || day.location || 'Destination Highlight');
  }

  return slides;
}

async function fetchWikipediaGalleryPhotos(query, limit = 6) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=${limit}&prop=pageimages&pithumbsize=1400&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    const results = [];
    for (const p of pages) {
      const src = p?.thumbnail?.source;
      const w = p?.thumbnail?.width || 0;
      const h = p?.thumbnail?.height || 0;
      const title = String(p?.title || '').trim();
      if (!src || w < 500 || w < h * 0.95) continue;
      if (/\.(svg|png)$/i.test(src) && /logo|map|flag|seal|icon|coat_of_arms/i.test(src)) continue;
      results.push({ url: src, caption: title || q });
    }
    return results;
  } catch (err) {
    return [];
  }
}

function getDayGallerySignature(day) {
  if (!day) return '';
  const locs = (day.events || [])
    .map((e) => String(e?.location || '').trim())
    .filter(Boolean)
    .slice(0, 4)
    .join('|');
  return `${day.id}::${day.location || ''}::${day.scene || ''}::${day.customCardUrl || ''}::${day.customBgUrl || ''}::${locs}`;
}

async function loadAttractionGalleryForDay(day) {
  if (!day) return;
  const sig = getDayGallerySignature(day);
  if (attractionGalleryCache.has(sig)) {
    return attractionGalleryCache.get(sig);
  }
  if (pendingGalleryFetches.has(sig)) {
    return pendingGalleryFetches.get(sig);
  }

  const job = (async () => {
    const baseSlides = buildInstantSlidesForDay(day);
    const seen = new Set(baseSlides.map((s) => s.url));
    const combined = [...baseSlides];

    const addUnique = (items) => {
      for (const it of items) {
        if (!it?.url || seen.has(it.url)) continue;
        seen.add(it.url);
        combined.push(it);
        if (combined.length >= 8) break;
      }
    };

    const queries = [];
    const seenQueries = new Set();
    const pushQuery = (q) => {
      const clean = String(q || '').trim();
      const low = clean.toLowerCase();
      if (!clean || clean.length < 3 || seenQueries.has(low)) return;
      seenQueries.add(low);
      queries.push(clean);
    };

    if (day.cardLandmark) pushQuery(day.cardLandmark);
    if (day.landmark) pushQuery(day.landmark);

    (day.events || []).forEach((ev) => {
      if (queries.length >= 4) return;
      const loc = String(ev?.location || '').trim();
      if (loc && !/^https?:\/\//i.test(loc) && !/west covina|la puente/i.test(loc)) {
        pushQuery(loc);
      }
    });

    if (day.location) {
      pushQuery(`${day.locationFullName || day.location} landmarks attractions`);
    }

    const batches = await Promise.all(
      queries.slice(0, 4).map((q) => fetchWikipediaGalleryPhotos(q, 5))
    );
    batches.forEach(addUnique);

    attractionGalleryCache.set(sig, combined);
    return combined;
  })();

  pendingGalleryFetches.set(sig, job);
  try {
    return await job;
  } finally {
    pendingGalleryFetches.delete(sig);
  }
}

function stopHeroSlideshow() {
  if (dashState.slideTimer) {
    clearInterval(dashState.slideTimer);
    dashState.slideTimer = null;
  }
}

function updateSlidePlayPauseUi() {
  const dot = document.getElementById('dashSlidePlayDot');
  const lbl = document.getElementById('dashSlidePlayLabel');
  if (dot) {
    dot.className = dashState.autoPlay
      ? 'w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse'
      : 'w-1.5 h-1.5 rounded-full bg-amber-300';
  }
  if (lbl) {
    lbl.textContent = dashState.autoPlay ? 'Auto' : 'Paused';
  }
}

function startHeroSlideshowIfNeeded() {
  stopHeroSlideshow();
  updateSlidePlayPauseUi();
  if (!dashState.autoPlay || dashState.slides.length <= 1) return;

  dashState.slideTimer = setInterval(() => {
    if (document.hidden || appStore.activeTab !== 'dashboard') return;
    if (!dashState.autoPlay || dashState.slides.length <= 1) return;
    dashState.slideIndex = (dashState.slideIndex + 1) % dashState.slides.length;
    applyCurrentHeroSlide();
  }, 5000);
}

function crossfadeDashHeroImage(url) {
  if (!url || url === dashState.currentHeroSrc) return;
  const imgA = document.getElementById('dashHeroPhotoA');
  const imgB = document.getElementById('dashHeroPhotoB');
  if (!imgA || !imgB) return;

  const nextSlot = dashState.activeHeroImgSlot === 'A' ? 'B' : 'A';
  const incoming = nextSlot === 'A' ? imgA : imgB;
  const outgoing = nextSlot === 'A' ? imgB : imgA;

  const preloader = new Image();
  preloader.onload = () => {
    incoming.src = url;
    incoming.classList.remove('opacity-0', 'scale-105');
    incoming.classList.add('opacity-100', 'scale-100');
    outgoing.classList.remove('opacity-100', 'scale-100');
    outgoing.classList.add('opacity-0', 'scale-105');
    dashState.activeHeroImgSlot = nextSlot;
    dashState.currentHeroSrc = url;
  };
  preloader.onerror = () => {
    // Keep existing crisp photo if remote thumbnail fails
  };
  preloader.src = url;
}

function renderHeroThumbnailStack() {
  const stack = document.getElementById('dashHeroThumbs');
  if (!stack) return;

  const slides = dashState.slides;
  if (slides.length <= 1) {
    stack.classList.add('hidden');
    return;
  }
  stack.classList.remove('hidden');

  const maxVisible = 3;
  const visible = slides.slice(0, maxVisible);
  const extraCount = Math.max(0, slides.length - maxVisible);

  const thumbsHtml = visible.map((sl, idx) => `
    <button
      type="button"
      data-dash-thumb-idx="${idx}"
      title="${esc(sl.caption)}"
      class="dash-thumb-btn ${idx === dashState.slideIndex ? 'is-active' : ''}"
    >
      <img
        src="${esc(sl.url)}"
        alt="${esc(sl.caption)}"
        class="w-full h-full object-cover object-center"
      />
    </button>
  `).join('');

  const moreBtnHtml = extraCount > 0 ? `
    <button
      type="button"
      id="dashThumbMoreBtn"
      title="View next attraction photo (${slides.length} total)"
      class="dash-thumb-btn flex items-center justify-center text-[11px] font-extrabold text-white bg-black/60 ${dashState.slideIndex >= maxVisible ? 'is-active' : ''}"
    >
      <span>+${extraCount}</span>
    </button>
  ` : '';

  stack.innerHTML = thumbsHtml + moreBtnHtml;

  stack.querySelectorAll('[data-dash-thumb-idx]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.dashThumbIdx);
      dashState.autoPlay = false; // User clicked photo -> pause auto-slideshow
      dashState.slideIndex = idx;
      stopHeroSlideshow();
      updateSlidePlayPauseUi();
      applyCurrentHeroSlide();
    });
  });

  document.getElementById('dashThumbMoreBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    dashState.autoPlay = false;
    dashState.slideIndex = dashState.slideIndex < maxVisible
      ? maxVisible
      : (dashState.slideIndex + 1) % slides.length;
    stopHeroSlideshow();
    updateSlidePlayPauseUi();
    applyCurrentHeroSlide();
  });
}

function applyCurrentHeroSlide() {
  const slide = dashState.slides[dashState.slideIndex] || dashState.slides[0];
  if (!slide) return;

  crossfadeDashHeroImage(slide.url);

  const captionEl = document.getElementById('dashHeroPhotoCaption');
  if (captionEl) {
    const countSuffix = dashState.slides.length > 1
      ? ` · ${dashState.slideIndex + 1}/${dashState.slides.length}`
      : '';
    captionEl.textContent = `${slide.caption}${countSuffix}`;
  }

  renderHeroThumbnailStack();
}

function syncHeroForActiveDay(day) {
  const locText = document.getElementById('dashHeroLocationText');
  const dayBadge = document.getElementById('dashHeroDayBadge');

  if (locText) locText.textContent = day?.location || 'Select Destination';
  if (dayBadge) {
    dayBadge.textContent = day
      ? `${day.shortDay || 'DAY 1'}${day.shortDate ? ` · ${day.shortDate}` : ''}`
      : 'Trip';
  }

  renderDashHeroStageBadge();
  refreshHeroLiveTickers();

  if (!day) return;

  const sig = getDayGallerySignature(day);
  if (sig !== dashState.activeDaySignature) {
    dashState.activeDaySignature = sig;
    dashState.slides = attractionGalleryCache.get(sig) || buildInstantSlidesForDay(day);
    dashState.slideIndex = 0;
    dashState.autoPlay = true; // Fresh day resumes smooth auto-slideshow
    applyCurrentHeroSlide();
    startHeroSlideshowIfNeeded();

    if (!attractionGalleryCache.has(sig)) {
      loadAttractionGalleryForDay(day).then((fullSlides) => {
        if (dashState.activeDaySignature !== sig || !Array.isArray(fullSlides) || fullSlides.length === 0) return;
        const prevLen = dashState.slides.length;
        dashState.slides = fullSlides;
        if (dashState.slideIndex >= fullSlides.length) dashState.slideIndex = 0;
        renderHeroThumbnailStack();
        requestAnimationFrame(() => refreshHeroLiveTickers({ force: true }));
        if (prevLen <= 1 && fullSlides.length > 1 && dashState.autoPlay) {
          startHeroSlideshowIfNeeded();
        }
      });
    }
  } else {
    renderHeroThumbnailStack();
  }
}

/**
 * ============================================================================
 * 2. CUTE LIVE DESTINATION LOCAL TIME CLOCK
 * ============================================================================
 */
export function updateDashboardClock() {
  const weather = appStore.activeWeatherData;
  const hasOffset = weather && Number.isFinite(Number(weather.utcOffsetSeconds));

  let h24;
  let mNum;
  let sNum;
  let zoneText = 'Local';

  if (hasOffset) {
    const destNow = new Date(Date.now() + Number(weather.utcOffsetSeconds) * 1000);
    h24 = destNow.getUTCHours();
    mNum = destNow.getUTCMinutes();
    sNum = destNow.getUTCSeconds();

    const localOffsetSec = -new Date().getTimezoneOffset() * 60;
    const isDifferentZone = Math.abs(Number(weather.utcOffsetSeconds) - localOffsetSec) >= 60;
    const activeDay = appStore.state?.days?.[appStore.activeCarouselIndex];
    const cityShort = String(activeDay?.location || '').split(',')[0].trim();
    zoneText = isDifferentZone && cityShort ? cityShort : 'Local';
  } else {
    const now = new Date();
    h24 = now.getHours();
    mNum = now.getMinutes();
    sNum = now.getSeconds();
  }

  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  const m = String(mNum).padStart(2, '0');
  const s = String(sNum).padStart(2, '0');

  const hrsEl = document.getElementById('clockHours');
  const minEl = document.getElementById('clockMinutes');
  const secEl = document.getElementById('clockSeconds');
  const perEl = document.getElementById('clockPeriod');
  const zoneEl = document.getElementById('dashClockZoneLabel');
  const skyEl = document.getElementById('dashClockSkyIcon');

  if (hrsEl) hrsEl.textContent = String(h12);
  if (minEl) minEl.textContent = m;
  if (perEl) perEl.textContent = period;
  if (zoneEl) zoneEl.textContent = zoneText;

  if (secEl && secEl.textContent !== s) {
    secEl.textContent = s;
    secEl.classList.remove('animate-tickPop');
    void secEl.offsetWidth;
    secEl.classList.add('animate-tickPop');
  }

  if (skyEl) {
    const isNight = weather && typeof weather.isNight === 'boolean'
      ? weather.isNight
      : (h24 < 6 || h24 >= 19);
    const nextSkyMode = isNight ? 'night' : 'day';
    if (skyEl.dataset.skyMode !== nextSkyMode) {
      skyEl.dataset.skyMode = nextSkyMode;
      skyEl.innerHTML = getAnimatedWeatherSvg(weather?.code ?? 0, 'w-4 h-4', isNight);
    }
  }
}

/**
 * ============================================================================
 * 3. MINI 3D DESTINATION SPOTLIGHT CAROUSEL (Frameless Bottom-Left Bento Row)
 * ============================================================================
 */
function renderDashMiniSpotlight() {
  const track = document.getElementById('dashMiniCarouselTrack');
  const dots = document.getElementById('dashMiniDots');
  const counter = document.getElementById('dashMiniCounter');
  if (!track || !dots || !counter) return;

  const days = appStore.state?.days || [];
  if (days.length === 0) {
    track.dataset.dayIds = '';
    track.innerHTML = `<div class="rounded-2xl bg-white/8 border border-dashed border-white/15 px-6 py-8 text-xs text-white/60">No days added yet. Click "+ Add Day" above.</div>`;
    dots.innerHTML = '';
    counter.textContent = '0 / 0';
    return;
  }

  if (appStore.activeCarouselIndex >= days.length) appStore.activeCarouselIndex = 0;
  counter.textContent = `${appStore.activeCarouselIndex + 1} / ${days.length}`;

  const total = days.length;
  const vw = window.innerWidth;
  const isMobile = vw < 640;
  const nextDayIds = days.map((d) => d.id).join('|');
  const needsRebuild = track.dataset.dayIds !== nextDayIds;

  if (needsRebuild) {
    track.dataset.dayIds = nextDayIds;
    track.innerHTML = days.map((day, idx) => `
      <div
        data-mini-card="${idx}"
        data-day-id="${esc(day.id)}"
        data-is-center="0"
        class="group absolute w-[min(70vw,224px)] sm:w-[266px] h-[152px] sm:h-[168px] rounded-2xl overflow-hidden border border-white/25 bg-[#12141c] shadow-[0_18px_42px_rgba(0,0,0,0.62)] transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] will-change-transform cursor-pointer"
      >
        <img
          data-mini-photo
          src="${esc(getCardPhotoUrl(day))}"
          alt="${esc(day.location || day.title)}"
          onerror="this.onerror=null;this.src='https://placehold.co/600x400/181920/ffffff?text=${encodeURIComponent(day.location || 'Day')}';"
          class="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/32 to-black/15"></div>

        <div class="relative z-10 h-full p-3 flex flex-col justify-between">
          <div class="flex items-center justify-between gap-1.5">
            <span data-mini-badge class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-black/55 border border-white/20 backdrop-blur-md text-white">
              ${esc(day.shortDay || `DAY ${idx + 1}`)}${day.shortDate ? ` · ${esc(day.shortDate)}` : ''}
            </span>
            <span data-mini-temp class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-white/18 border border-white/20 backdrop-blur-md text-orange-100 tabular-nums">
              ${esc(day.temp || '72°F')}
            </span>
          </div>

          <div class="space-y-0.5">
            <div data-mini-loc class="text-[9px] font-bold uppercase tracking-widest text-sky-300 truncate">${esc(day.location || '')}</div>
            <h4 data-mini-title class="text-xs sm:text-sm font-bold text-white leading-snug truncate">${esc(day.title)}</h4>
            <div class="flex items-center justify-between gap-2 text-[10px] text-white/75">
              <span data-mini-stops class="truncate">${day.events.length} stop${day.events.length === 1 ? '' : 's'}</span>
              <span data-mini-open class="text-sky-300 font-semibold shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">View →</span>
            </div>
          </div>
        </div>
      </div>
    `).join('');

    track.querySelectorAll('[data-mini-card]').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = Number(card.dataset.miniCard);
        if (card.dataset.isCenter === '1') {
          plannerHooks.setActiveTab('schedule');
        } else {
          setActiveCarouselIndex(idx);
        }
      });
    });
  }

  const stepX = isMobile ? Math.round(Math.min(155, Math.max(118, vw * 0.43))) : 216;

  track.querySelectorAll('[data-mini-card]').forEach((card, idx) => {
    const day = days[idx];
    if (!day) return;

    let offset = idx - appStore.activeCarouselIndex;
    if (offset > total / 2) offset -= total;
    if (offset < -total / 2) offset += total;

    const absOff = Math.abs(offset);
    const isCenter = offset === 0;
    const isHidden = absOff > 1;
    const xShift = offset * stepX;
    const zShift = isCenter ? 22 : -110 * absOff;
    const rotY = offset * (isMobile ? -15 : -22);
    const scale = isCenter ? 1 : Math.max(0.8, 1 - absOff * 0.13);
    const opacity = isHidden ? 0 : (isCenter ? 1 : 0.68);
    const zIndex = 30 - absOff * 10;

    card.dataset.miniCard = String(idx);
    card.dataset.isCenter = isCenter ? '1' : '0';
    card.style.transform = `translate3d(${xShift}px, 0, ${zShift}px) rotateY(${rotY}deg) scale(${scale})`;
    card.style.opacity = String(opacity);
    card.style.visibility = isHidden ? 'hidden' : 'visible';
    card.style.zIndex = String(zIndex);
    card.style.pointerEvents = isHidden ? 'none' : 'auto';
    card.classList.toggle('ring-1', isCenter);
    card.classList.toggle('ring-orange-300/65', isCenter);

    const photoEl = card.querySelector('[data-mini-photo]');
    const nextPhoto = getCardPhotoUrl(day);
    if (photoEl && photoEl.getAttribute('src') !== nextPhoto) {
      photoEl.setAttribute('src', nextPhoto);
    }
    const badgeEl = card.querySelector('[data-mini-badge]');
    if (badgeEl) badgeEl.textContent = `${day.shortDay || `DAY ${idx + 1}`}${day.shortDate ? ` · ${day.shortDate}` : ''}`;
    const tempEl = card.querySelector('[data-mini-temp]');
    if (tempEl) tempEl.textContent = day.temp || '72°F';
    const locEl = card.querySelector('[data-mini-loc]');
    if (locEl) locEl.textContent = day.location || '';
    const titleEl = card.querySelector('[data-mini-title]');
    if (titleEl) titleEl.textContent = day.title;
    const stopsEl = card.querySelector('[data-mini-stops]');
    if (stopsEl) stopsEl.textContent = `${day.events.length} stop${day.events.length === 1 ? '' : 's'}`;
  });

  dots.innerHTML = days.map((_, idx) => `
    <button type="button" data-mini-dot="${idx}" aria-label="Focus Day ${idx + 1}" class="h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
      idx === appStore.activeCarouselIndex ? 'w-6 bg-gradient-to-r from-orange-400 to-sky-400' : 'w-1.5 bg-white/25 hover:bg-white/50'
    }"></button>
  `).join('');

  dots.querySelectorAll('[data-mini-dot]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveCarouselIndex(Number(btn.dataset.miniDot)));
  });
}

/**
 * ============================================================================
 * 4. TOP-RIGHT TWIN CARDS (Weather Summary + Upcoming Booki Card)
 * ============================================================================
 */
function renderDashWeatherTwinCard(day) {
  const locEl = document.getElementById('dashWeatherLocation');
  const iconEl = document.getElementById('dashWeatherIcon');
  const hiLoEl = document.getElementById('dashWeatherHiLo');
  const dnEl = document.getElementById('dashWeatherDayNight');
  const descEl = document.getElementById('dashWeatherDesc');
  const tempEl = document.getElementById('dashWeatherTemp');
  const toggleBtn = document.getElementById('dashToggleWeatherDrawerBtn');

  const weather = appStore.activeWeatherData;
  const locShort = String(day?.location || 'Destination').split(',')[0].trim();
  const isNight = Boolean(weather?.isNight);
  const code = weather?.code ?? 0;
  const meta = weatherCodeToMeta(code, isNight);
  const today = weather?.daily?.[0] || null;
  const tempDisplay = (weather?.temp || day?.temp || '--°F').replace('F', '');

  if (locEl) locEl.textContent = locShort.toUpperCase();
  if (iconEl) iconEl.innerHTML = getAnimatedWeatherSvg(code, 'w-6 h-6', isNight);
  if (hiLoEl) {
    hiLoEl.textContent = today
      ? `H: ${today.max}° · L: ${today.min}°`
      : '7-Day live outlook';
  }
  if (dnEl) {
    dnEl.textContent = isNight ? 'Night' : 'Day';
    dnEl.className = isNight
      ? 'px-2 py-0.2 rounded-full text-[9px] font-bold bg-indigo-400/22 border border-indigo-300/40 text-indigo-100'
      : 'px-2 py-0.2 rounded-full text-[9px] font-bold bg-amber-400/20 border border-amber-300/35 text-amber-100';
  }
  if (descEl) descEl.textContent = weather ? meta.desc : 'Syncing sky…';
  if (tempEl) tempEl.textContent = tempDisplay;
  if (toggleBtn) {
    toggleBtn.textContent = dashState.weatherSectionOpen ? 'Hide 7-Day' : '7-Day';
    toggleBtn.className = dashState.weatherSectionOpen
      ? 'px-2.5 py-0.5 rounded-full bg-sky-500/32 hover:bg-sky-500/45 border border-sky-300/60 text-[10px] font-bold text-white shadow-sm transition-all cursor-pointer shrink-0'
      : 'px-2.5 py-0.5 rounded-full bg-white/12 hover:bg-sky-500/30 border border-white/18 text-[10px] font-bold text-sky-200 transition-all cursor-pointer shrink-0';
  }
}

function renderDashBookingTwinCard() {
  const iconEl = document.getElementById('dashBookingTypeIcon');
  const kickerEl = document.getElementById('dashBookingKicker');
  const bodyEl = document.getElementById('dashBookingBody');
  if (!bodyEl) return;

  const state = appStore.state;
  const list = (state?.reservations || []).filter((r) => r.status !== 'cancelled');
  const confirmed = list.filter((r) => r.status === 'confirmed');
  const priorityList = confirmed.length > 0 ? confirmed : list;

  const featured =
    priorityList.find((r) => r.type === 'flight') ||
    priorityList.find((r) => r.type === 'hotel') ||
    priorityList[0] ||
    null;

  if (!featured) {
    if (iconEl) iconEl.innerHTML = ICONS.plane;
    if (kickerEl) kickerEl.textContent = 'TRIP PLAN';
    bodyEl.innerHTML = `
      <div class="space-y-2">
        <div>
          <div class="text-[10px] text-white/50">First Departure</div>
          <div class="text-xs font-bold text-white truncate">${esc(state?.meta?.firstDeparture || 'Flexible')}</div>
        </div>
        <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
          <span class="text-[10px] text-white/55 truncate">${esc(state?.meta?.tripLength || '')}</span>
          <span class="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-sky-200 truncate">${esc(state?.meta?.hotelPlan || 'Add Booking')}</span>
        </div>
      </div>
    `;
    return;
  }

  const second = priorityList.find((r) => r.id !== featured.id) || null;
  const tMeta = getCategoryMeta(featured.type);
  const sMeta = RESERVATION_STATUS_META[featured.status] || RESERVATION_STATUS_META.pending;
  const startFmt = formatBookingDateTime(featured.startDate, featured.startTime, featured.checkIn);

  if (iconEl) iconEl.innerHTML = ICONS[tMeta.icon] || ICONS.ticket;
  if (kickerEl) kickerEl.textContent = (tMeta.shortLabel || 'BOOKI').toUpperCase();

  bodyEl.innerHTML = `
    <button type="button" data-dash-open-res="${esc(featured.id)}" class="w-full text-left group/bk space-y-0.5 cursor-pointer">
      <div class="flex items-center justify-between gap-1.5">
        <span class="text-[10px] text-sky-200/85 font-semibold truncate tabular-nums">${esc(startFmt || featured.provider || 'Scheduled')}</span>
        <span class="w-2 h-2 rounded-full shrink-0 ${sMeta.dotClass}" title="${esc(sMeta.label)}"></span>
      </div>
      <div class="text-xs font-bold text-white group-hover/bk:text-sky-200 transition-colors truncate">${esc(featured.title)}</div>
    </button>
    ${second ? `
      <button type="button" data-dash-open-res="${esc(second.id)}" class="w-full text-left pt-1.5 border-t border-white/10 group/bk2 space-y-0.5 cursor-pointer">
        <div class="text-[10px] text-white/50 truncate tabular-nums">${esc(formatBookingDateTime(second.startDate, second.startTime, second.checkIn) || second.provider || '')}</div>
        <div class="text-[11px] font-semibold text-white/85 group-hover/bk2:text-orange-200 transition-colors truncate">${esc(second.title)}</div>
      </button>
    ` : `
      <div class="pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 text-[10px] text-white/55">
        <span class="truncate">${esc(featured.location || state?.meta?.hotelPlan || '')}</span>
        <span class="font-bold text-emerald-300 shrink-0">${confirmed.length}/${list.length} ok</span>
      </div>
    `}
  `;

  bodyEl.querySelectorAll('[data-dash-open-res]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const resId = btn.dataset.dashOpenRes;
      plannerHooks.requireUnlock(
        () => plannerHooks.scrollToReservationCard(resId),
        {
          title: 'Unlock Booki',
          reason: 'Enter your PIN or Password to view full Booki reservation details.'
        }
      );
    });
  });
}

/**
 * ============================================================================
 * 5. DOTTED-MATRIX WORLD DESTINATIONS MAP (This Trip + Full "Places I've Been")
 * ============================================================================
 */
const WORLD_LAND_POLYGONS = [
  [[-168, 66], [-140, 70], [-95, 72], [-75, 62], [-60, 48], [-74, 40], [-81, 25], [-90, 20], [-83, 9], [-98, 15], [-112, 24], [-125, 42], [-148, 60]],
  [[-55, 60], [-20, 68], [-22, 82], [-58, 78]],
  [[-80, 10], [-62, 11], [-35, -6], [-40, -23], [-58, -38], [-68, -55], [-75, -45], [-72, -18], [-81, -5]],
  [[-10, 36], [28, 36], [42, 46], [52, 66], [24, 71], [5, 61], [-9, 44]],
  [[-17, 15], [-6, 35], [10, 37], [34, 31], [51, 12], [41, -12], [28, -34], [18, -34], [10, -6], [-14, 5]],
  [[28, 41], [62, 70], [135, 72], [170, 65], [142, 44], [122, 31], [108, 12], [98, 16], [80, 8], [67, 24], [52, 24], [36, 30]],
  [[130, 31], [145, 44], [146, 38], [135, 30]],
  [[96, 5], [128, -1], [126, -9], [104, -7]],
  [[114, -22], [130, -12], [153, -25], [148, -38], [131, -32], [115, -34]]
];

function pointInPolygon(lng, lat, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) &&
      (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

let cachedWorldDotsSvg = null;
function getWorldDotMatrixSvg() {
  if (cachedWorldDotsSvg) return cachedWorldDotsSvg;
  const cols = 46;
  const rows = 21;
  const w = 460;
  const h = 210;
  let dots = '';

  for (let r = 0; r < rows; r++) {
    const lat = 78 - (r / (rows - 1)) * 136;
    const cy = 10 + (r / (rows - 1)) * (h - 20);
    for (let c = 0; c < cols; c++) {
      const lng = -170 + (c / (cols - 1)) * 340;
      const cx = 10 + (c / (cols - 1)) * (w - 20);
      const isLand = WORLD_LAND_POLYGONS.some((poly) => pointInPolygon(lng, lat, poly));
      if (isLand) {
        dots += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.15" fill="rgba(226,232,240,0.44)"/>`;
      }
    }
  }
  cachedWorldDotsSvg = dots;
  return dots;
}

function projectToDotMap(lat, lng) {
  const clampedLng = Math.max(-170, Math.min(170, Number(lng) || 0));
  const clampedLat = Math.max(-58, Math.min(78, Number(lat) || 0));
  const x = 10 + ((clampedLng + 170) / 340) * 440;
  const y = 10 + ((78 - clampedLat) / 136) * 190;
  return { x, y };
}

function resolveDayCoords(day) {
  if (!day) return null;
  if (day.locationCoords && Number.isFinite(Number(day.locationCoords.lat)) && Number.isFinite(Number(day.locationCoords.lng))) {
    return day.locationCoords;
  }
  const direct = resolveCachedCoords(day.location);
  if (direct) return direct;
  for (const ev of day.events || []) {
    if (ev?.locationCoords && Number.isFinite(Number(ev.locationCoords.lat)) && Number.isFinite(Number(ev.locationCoords.lng))) {
      return ev.locationCoords;
    }
    const evCoords = resolveCachedCoords(ev?.location);
    if (evCoords) return evCoords;
  }
  return null;
}

function getDayVisitStatus(trip, day) {
  const stage = normalizeTripStage(trip?.stage);
  const events = Array.isArray(day?.events) ? day.events : [];
  const completedCount = events.filter((ev) => Boolean(ev?.completed)).length;
  const totalCount = events.length;

  if (stage === 'cancelled' || stage === 'wishlist') {
    return { visited: false, allStopsDone: false, completedCount, totalCount };
  }

  const allStopsDone = totalCount > 0 && completedCount === totalCount;
  const visited = stage === 'completed' || completedCount > 0;
  return { visited, allStopsDone, completedCount, totalCount };
}

function normalizePlaceDedupeKey(locationName, coords) {
  const cityPart = String(locationName || '').split(',')[0].trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (cityPart) return `loc:${cityPart}`;
  return `geo:${Math.round(Number(coords.lat) * 2)}:${Math.round(Number(coords.lng) * 2)}`;
}

/**
 * Scan ALL Saved Trips to Build the "Places I've Been" Atlas
 * - Visited: every destination in a Completed trip, plus any day with checked-off stops
 * - Upcoming/Planned: subtle background pins from active/upcoming/booked/planning trips
 */
function collectAllTripsDestinations() {
  const trips = Array.isArray(appStore.trips) ? appStore.trips : [];
  const visitedMap = new Map();
  const plannedMap = new Map();
  const visitedTripIds = new Set();

  trips.forEach((trip) => {
    const stage = normalizeTripStage(trip?.stage);
    if (stage === 'cancelled') return;

    (trip?.days || []).forEach((day, dayIdx) => {
      const coords = resolveDayCoords(day);
      if (!coords) return;

      const status = getDayVisitStatus(trip, day);
      const pt = projectToDotMap(coords.lat, coords.lng);
      const locLabel = String(day.location || day.title || 'Destination').trim();
      const key = normalizePlaceDedupeKey(locLabel, coords);

      if (status.visited) {
        visitedTripIds.add(trip.id);
        const existing = visitedMap.get(key);
        const dateStamp = String(day.isoDate || '').trim();
        if (!existing) {
          visitedMap.set(key, {
            key,
            location: locLabel,
            coords,
            x: pt.x,
            y: pt.y,
            tripId: trip.id,
            tripTitle: trip.meta?.title || 'Saved Trip',
            dayIdx,
            shortDate: day.shortDate || '',
            isoDate: dateStamp,
            photo: getCardPhotoUrl(day),
            tripIds: new Set([trip.id]),
            completedStops: status.completedCount,
            totalStops: status.totalCount,
            isCompletedTrip: stage === 'completed'
          });
        } else {
          existing.tripIds.add(trip.id);
          existing.completedStops += status.completedCount;
          existing.totalStops += status.totalCount;
          if (stage === 'completed') existing.isCompletedTrip = true;
          if (dateStamp && (!existing.isoDate || dateStamp > existing.isoDate)) {
            existing.isoDate = dateStamp;
            existing.shortDate = day.shortDate || existing.shortDate;
            existing.tripId = trip.id;
            existing.tripTitle = trip.meta?.title || existing.tripTitle;
            existing.dayIdx = dayIdx;
            existing.photo = getCardPhotoUrl(day);
          }
        }
      } else if (stage !== 'wishlist') {
        if (!plannedMap.has(key)) {
          plannedMap.set(key, {
            key,
            location: locLabel,
            x: pt.x,
            y: pt.y,
            tripId: trip.id,
            tripTitle: trip.meta?.title || 'Planned Trip',
            dayIdx
          });
        }
      }
    });
  });

  // Remove planned background dots that are already marked visited
  visitedMap.forEach((_, key) => plannedMap.delete(key));

  const visitedPlaces = Array.from(visitedMap.values()).sort((a, b) =>
    (b.isoDate || '').localeCompare(a.isoDate || '')
  );
  const plannedPlaces = Array.from(plannedMap.values());

  return {
    visitedPlaces,
    plannedPlaces,
    visitedTripCount: visitedTripIds.size
  };
}

function renderDashDottedMap(tripStats) {
  const container = document.getElementById('dashDottedMapContainer');
  const pillEl = document.getElementById('dashMapTelemetryPill');
  if (!container) return;

  if (tripStats) dashState.lastTripStats = tripStats;
  const stats = tripStats || dashState.lastTripStats || analyzeTripTimeline(appStore.state);

  const state = appStore.state;
  const days = state?.days || [];
  const activeDay = days[appStore.activeCarouselIndex] || days[0];
  const atlas = collectAllTripsDestinations();
  const visitedCount = atlas.visitedPlaces.length;
  const isVisitedMode = dashState.mapMode === 'visited';

  // Header telemetry pill updates per mode
  if (pillEl) {
    if (isVisitedMode) {
      pillEl.textContent = visitedCount > 0
        ? `${visitedCount} place${visitedCount === 1 ? '' : 's'} · ${atlas.visitedTripCount} trip${atlas.visitedTripCount === 1 ? '' : 's'}`
        : '0 visited yet';
    } else {
      const baseText = stats.totalDistanceMiles > 0
        ? `${formatDistance(stats.totalDistanceMiles)} · ${formatDuration(stats.totalTravelMinutes)}`
        : `${days.length} day${days.length === 1 ? '' : 's'}`;
      pillEl.textContent = baseText;
    }
  }

  // Top-left frosted mode toggle pill (This Trip vs. Visited Places Across All Trips)
  const modeToggleHtml = `
    <div data-dash-map-control="1" class="absolute left-2 top-2 z-20 inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#0f131f]/82 backdrop-blur-xl border border-white/18 shadow-lg">
      <button
        type="button"
        data-dash-map-mode="trip"
        data-dash-map-control="1"
        class="px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer ${!isVisitedMode ? 'bg-gradient-to-r from-orange-500/90 to-sky-500/90 text-white shadow-sm' : 'text-white/65 hover:text-white'}"
      >This Trip</button>
      <button
        type="button"
        data-dash-map-mode="visited"
        data-dash-map-control="1"
        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer ${isVisitedMode ? 'bg-emerald-500/85 text-slate-950 shadow-sm' : 'text-emerald-200/80 hover:text-emerald-100'}"
      >
        <span class="w-1.5 h-1.5 rounded-full ${isVisitedMode ? 'bg-slate-950' : 'bg-emerald-400'}"></span>
        <span>Visited${visitedCount > 0 ? ` (${visitedCount})` : ''}</span>
      </button>
    </div>
  `;

  if (isVisitedMode) {
    // Ensure a valid selected visited place
    if (
      visitedCount > 0 &&
      !atlas.visitedPlaces.some((p) => p.key === dashState.selectedVisitedKey)
    ) {
      dashState.selectedVisitedKey = atlas.visitedPlaces[0].key;
    }
    const selectedPlace = atlas.visitedPlaces.find((p) => p.key === dashState.selectedVisitedKey) || null;

    // Subtle travel arcs linking visited places chronologically
    const chronoVisited = [...atlas.visitedPlaces].reverse();
    let visitedArcsSvg = '';
    for (let i = 0; i < chronoVisited.length - 1; i++) {
      const a = chronoVisited[i];
      const b = chronoVisited[i + 1];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist > 4) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 - Math.min(28, dist * 0.25);
        visitedArcsSvg += `<path d="M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}" fill="none" stroke="#34d399" stroke-width="1.35" class="dash-map-arc" opacity="0.58"/>`;
      }
    }

    // Faint background dots for planned (not-yet-visited) trips
    const plannedDotsSvg = atlas.plannedPlaces.map((p) => `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.6" fill="#38bdf8" opacity="0.35">
        <title>${esc(p.location)} (Planned · ${esc(p.tripTitle)})</title>
      </circle>
    `).join('');

    // Prominent emerald pins for all Visited Places across every saved trip
    const visitedPinsSvg = atlas.visitedPlaces.map((p) => {
      const isSelected = selectedPlace && p.key === selectedPlace.key;
      const tripCount = p.tripIds.size;
      return `
        <g data-visited-pin="${esc(p.key)}" data-dash-map-control="1" class="cursor-pointer">
          <title>${esc(p.location)} · Visited (${tripCount} trip${tripCount === 1 ? '' : 's'})</title>
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="12" fill="transparent"/>
          ${isSelected
            ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="8.5" fill="rgba(52,211,153,0.34)" class="dash-map-pin-pulse"/>`
            : `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6" fill="rgba(52,211,153,0.18)"/>`}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isSelected ? 5.5 : 4.2}" fill="#34d399" stroke="#06281e" stroke-width="1.6"/>
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isSelected ? 1.8 : 1.3}" fill="#ecfdf5"/>
        </g>
      `;
    }).join('');

    const legendHtml = `
      <div class="absolute left-2.5 bottom-2 z-10 inline-flex items-center gap-2 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-[9px] font-semibold text-white/70 pointer-events-none">
        <span class="inline-flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>Visited</span>
        ${atlas.plannedPlaces.length > 0 ? `<span class="inline-flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-sky-400/60"></span>Planned</span>` : ''}
      </div>
    `;

    const visitedCardHtml = selectedPlace ? `
      <div data-dash-map-control="1" class="absolute right-2.5 bottom-2.5 max-w-[250px] rounded-2xl bg-[#111c1e]/94 backdrop-blur-xl border border-emerald-400/35 p-2 pr-2.5 shadow-2xl flex items-center gap-2.5 z-20">
        <img
          src="${esc(selectedPlace.photo)}"
          alt="${esc(selectedPlace.location)}"
          class="w-10 h-10 rounded-xl object-cover border border-emerald-300/35 shrink-0"
        />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[9px] font-extrabold uppercase tracking-wider text-emerald-300 truncate">✓ Visited${selectedPlace.tripIds.size > 1 ? ` · ${selectedPlace.tripIds.size} trips` : ''}</span>
          </div>
          <div class="text-xs font-bold text-white truncate">${esc(selectedPlace.location)}</div>
          <div class="text-[10px] text-white/65 truncate">${esc(selectedPlace.tripTitle)}${selectedPlace.shortDate ? ` · ${esc(selectedPlace.shortDate)}` : ''}</div>
        </div>
        <button
          type="button"
          data-open-visited-trip="${esc(selectedPlace.tripId)}"
          data-open-visited-day="${selectedPlace.dayIdx}"
          data-dash-map-control="1"
          title="Open this trip"
          class="px-2 py-1 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/45 border border-emerald-400/45 text-[9.5px] font-bold text-emerald-100 transition-all cursor-pointer shrink-0"
        >${selectedPlace.tripId === appStore.activeTripId ? 'View' : 'Open'}</button>
      </div>
    ` : `
      <div data-dash-map-control="1" class="absolute right-2.5 bottom-2.5 max-w-[245px] rounded-2xl bg-[#161b28]/92 backdrop-blur-xl border border-white/18 px-3 py-2 shadow-2xl z-20">
        <div class="text-[10px] font-bold text-emerald-300">Start Your Travel Atlas</div>
        <div class="text-[10px] text-white/65 leading-snug mt-0.5">Mark a trip <strong>Completed</strong> or check off stops as you visit to pin places here.</div>
      </div>
    `;

    container.innerHTML = `
      ${modeToggleHtml}
      <svg viewBox="0 0 460 210" preserveAspectRatio="xMidYMid meet" class="w-full h-full opacity-95">
        ${getWorldDotMatrixSvg()}
        ${visitedArcsSvg}
        ${plannedDotsSvg}
        ${visitedPinsSvg}
      </svg>
      ${legendHtml}
      ${visitedCardHtml}
    `;

    bindDashMapInteractiveControls(container);
    return;
  }

  // --- MODE 1: THIS TRIP (Active Trip Pins with Visited Emerald Distinction) ---
  const pins = [];
  days.forEach((d, idx) => {
    const coords = resolveDayCoords(d);
    if (!coords) return;
    const pt = projectToDotMap(coords.lat, coords.lng);
    const visitStatus = getDayVisitStatus(state, d);
    pins.push({
      day: d,
      idx,
      x: pt.x,
      y: pt.y,
      isActive: idx === appStore.activeCarouselIndex,
      visited: visitStatus.visited
    });
  });

  let arcsSvg = '';
  for (let i = 0; i < pins.length - 1; i++) {
    const a = pins[i];
    const b = pins[i + 1];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist > 3) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - Math.min(28, dist * 0.25);
      const legVisited = a.visited && b.visited;
      arcsSvg += `<path d="M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}" fill="none" stroke="${legVisited ? '#34d399' : '#38bdf8'}" stroke-width="1.6" class="dash-map-arc" opacity="0.85"/>`;
    }
  }

  const pinsSvg = pins.map((p) => {
    const color = p.isActive
      ? (p.visited ? '#34d399' : '#fb923c')
      : (p.visited ? '#34d399' : '#38bdf8');
    const pulseFill = p.visited ? 'rgba(52,211,153,0.32)' : 'rgba(251,146,60,0.28)';
    return `
      <g data-trip-day-pin="${p.idx}" data-dash-map-control="1" class="cursor-pointer">
        <title>${esc(p.day.location || p.day.title)}${p.visited ? ' (Visited ✓)' : ''}</title>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="11" fill="transparent"/>
        ${p.isActive ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7.5" fill="${pulseFill}" class="dash-map-pin-pulse"/>` : ''}
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.isActive ? 5.2 : 3.8}" fill="${color}" stroke="#0f172a" stroke-width="1.6"/>
        ${p.visited ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="1.4" fill="#ecfdf5"/>` : ''}
      </g>
    `;
  }).join('');

  const activePhoto = activeDay ? getCardPhotoUrl(activeDay) : REAL_CARD_BACKDROPS.desert;
  const activeStopCount = activeDay?.events?.length || 0;
  const activeVisit = activeDay ? getDayVisitStatus(state, activeDay) : { visited: false };

  container.innerHTML = `
    ${modeToggleHtml}
    <svg viewBox="0 0 460 210" preserveAspectRatio="xMidYMid meet" class="w-full h-full opacity-95">
      ${getWorldDotMatrixSvg()}
      ${arcsSvg}
      ${pinsSvg}
    </svg>

    ${activeDay ? `
      <div class="absolute right-2.5 bottom-2.5 max-w-[235px] rounded-2xl bg-[#161b28]/92 backdrop-blur-xl border ${activeVisit.visited ? 'border-emerald-400/40' : 'border-white/22'} p-2 pr-3 shadow-2xl flex items-center gap-2.5 pointer-events-none">
        <img
          src="${esc(activePhoto)}"
          alt="${esc(activeDay.location || 'Stop')}"
          class="w-10 h-10 rounded-xl object-cover border border-white/20 shrink-0"
        />
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-[9px] font-bold uppercase tracking-wider ${activeVisit.visited ? 'text-emerald-300' : 'text-orange-300'} truncate">
              ${activeVisit.visited ? '✓ Visited · ' : ''}${esc(activeDay.tag || activeDay.shortDay || 'Active Stop')}
            </span>
          </div>
          <div class="text-xs font-bold text-white truncate">${esc(activeDay.location || activeDay.title)}</div>
          <div class="text-[10px] text-white/60 truncate tabular-nums">${activeStopCount} stop${activeStopCount === 1 ? '' : 's'} · Tap for Mapify</div>
        </div>
      </div>
    ` : ''}
  `;

  bindDashMapInteractiveControls(container);
}

function bindDashMapInteractiveControls(container) {
  if (!container) return;

  container.querySelectorAll('[data-dash-map-mode]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextMode = btn.dataset.dashMapMode === 'visited' ? 'visited' : 'trip';
      if (dashState.mapMode !== nextMode) {
        dashState.mapMode = nextMode;
        renderDashDottedMap();
      }
    });
  });

  container.querySelectorAll('[data-trip-day-pin]').forEach((pin) => {
    pin.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(pin.dataset.tripDayPin);
      if (Number.isFinite(idx)) {
        setActiveCarouselIndex(idx);
      }
    });
  });

  container.querySelectorAll('[data-visited-pin]').forEach((pin) => {
    pin.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = pin.dataset.visitedPin;
      if (key && dashState.selectedVisitedKey !== key) {
        dashState.selectedVisitedKey = key;
        renderDashDottedMap();
      }
    });
  });

  container.querySelectorAll('[data-open-visited-trip]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tripId = btn.dataset.openVisitedTrip;
      const dayIdx = Number(btn.dataset.openVisitedDay) || 0;
      if (!tripId) return;
      if (tripId !== appStore.activeTripId) {
        switchToTrip(tripId);
      }
      setActiveCarouselIndex(dayIdx);
      dashState.mapMode = 'trip';
      renderDashDottedMap();
    });
  });
}

/**
 * ============================================================================
 * 6. BOTTOM-RIGHT 3-RING TRIP GOALS CARD + TOP BAR BADGES & TRAVELER AVATARS
 * ============================================================================
 */
function renderDashGoalsAndBadges(tripStats) {
  const readiness = getReadinessStats();
  const budgetStats = getBudgetAnalytics(appStore.state);
  const reservations = (appStore.state?.reservations || []).filter((r) => r.status !== 'cancelled');
  const confirmedRes = reservations.filter((r) => r.status === 'confirmed').length;

  const circumference = 100.53;

  const readyPct = readiness.percent || 0;
  const readyRing = document.getElementById('heroProgressRing');
  const readyPctEl = document.getElementById('heroProgressPct');
  if (readyRing) readyRing.style.strokeDashoffset = String(circumference - (readyPct / 100) * circumference);
  if (readyPctEl) readyPctEl.textContent = `${readyPct}%`;

  const totalStops = tripStats.totalEvents || 0;
  const doneStops = tripStats.completedCount || 0;
  const stopsPct = totalStops > 0 ? Math.round((doneStops / totalStops) * 100) : 0;
  const stopsRing = document.getElementById('dashStopsRing');
  const stopsVal = document.getElementById('dashStopsVal');
  if (stopsRing) stopsRing.style.strokeDashoffset = String(circumference - (stopsPct / 100) * circumference);
  if (stopsVal) stopsVal.textContent = `${doneStops}/${totalStops}`;

  const budgetPct = budgetStats.estTotalHome > 0 && budgetStats.itemsWithFinalCount > 0
    ? Math.min(100, Math.round((budgetStats.finTotalHome / budgetStats.estTotalHome) * 100))
    : 0;
  const budgetRing = document.getElementById('dashBudgetRing');
  const budgetPctEl = document.getElementById('dashBudgetPct');
  if (budgetRing) budgetRing.style.strokeDashoffset = String(circumference - (budgetPct / 100) * circumference);
  if (budgetPctEl) budgetPctEl.textContent = `${budgetPct}%`;

  const bookingPct = reservations.length > 0 ? Math.round((confirmedRes / reservations.length) * 100) : readyPct;
  const overallPct = Math.round((readyPct * 0.5) + (bookingPct * 0.25) + (stopsPct * 0.25));

  const overallPctEl = document.getElementById('dashOverallGoalPct');
  const overallBarEl = document.getElementById('dashOverallGoalBar');
  if (overallPctEl) overallPctEl.textContent = `${overallPct}%`;
  if (overallBarEl) overallBarEl.style.width = `${overallPct}%`;

  const schedBadge = document.getElementById('tabBadgeSchedule');
  if (schedBadge) {
    if (tripStats.warningCount > 0) {
      schedBadge.textContent = `!${tripStats.warningCount}`;
      schedBadge.className = 'app-nav-badge app-nav-badge--warn';
    } else {
      schedBadge.className = 'app-nav-badge hidden';
    }
  }

  const bookiBadge = document.getElementById('tabBadgeBooki');
  if (bookiBadge) {
    if (reservations.length > 0) {
      bookiBadge.textContent = String(reservations.length);
      bookiBadge.className = 'app-nav-badge';
    } else {
      bookiBadge.className = 'app-nav-badge hidden';
    }
  }

  const chkBadge = document.getElementById('tabBadgeChecklist');
  if (chkBadge) {
    if (readiness.total > 0) {
      chkBadge.textContent = `${readyPct}%`;
      chkBadge.className = 'app-nav-badge';
    } else {
      chkBadge.className = 'app-nav-badge hidden';
    }
  }

  const avatarStack = document.getElementById('topBarTravelerAvatars');
  if (avatarStack) {
    const travelers = Array.isArray(appStore.state?.budget?.travelers) ? appStore.state.budget.travelers : [];
    const shown = travelers.slice(0, 4);
    const extra = travelers.length - shown.length;
    avatarStack.innerHTML = shown
      .map((t) => renderTravelerAvatarHtml(t, { size: 'sm', extraClass: 'ring-2 ring-[#121620] shadow-md' }))
      .join('') + (extra > 0
        ? `<span class="w-6 h-6 rounded-lg bg-white/15 border border-white/25 ring-2 ring-[#121620] text-[9px] font-extrabold text-white flex items-center justify-center">+${extra}</span>`
        : '');
  }
}

/**
 * ============================================================================
 * 7. GLOBAL SEARCH BAR (Respects Lock: Dashboard Days Only While Locked)
 * ============================================================================
 */
function runGlobalSearch(rawQuery) {
  const resultsBox = document.getElementById('globalSearchResults');
  const clearBtn = document.getElementById('globalSearchClear');
  if (!resultsBox) return;

  const q = String(rawQuery || '').trim().toLowerCase();
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', q.length === 0);
    clearBtn.classList.toggle('flex', q.length > 0);
  }

  if (q.length < 1) {
    resultsBox.classList.add('hidden');
    resultsBox.innerHTML = '';
    return;
  }

  const state = appStore.state;
  const locked = isAppCurrentlyLocked();
  const hits = [];

  // 1. Search Trip Days (Allowed on Dashboard even while locked; focuses day on Dashboard if locked)
  (state.days || []).forEach((day, dIdx) => {
    const dayBlob = `${day.title || ''} ${day.location || ''} ${day.subtitle || ''} ${day.tag || ''} ${day.shortDate || ''}`.toLowerCase();
    if (dayBlob.includes(q)) {
      hits.push({
        type: 'Day',
        tone: 'bg-orange-500/20 text-orange-200 border-orange-400/35',
        title: day.title || `Day ${dIdx + 1}`,
        sub: day.location || day.subtitle || '',
        onSelect: () => {
          setActiveCarouselIndex(dIdx);
          if (!isAppCurrentlyLocked()) {
            plannerHooks.setActiveTab('schedule');
          }
        }
      });
    }

    if (locked) return;

    (day.events || []).forEach((ev) => {
      const evBlob = `${ev.text || ''} ${ev.location || ''} ${ev.time || ''}`.toLowerCase();
      if (evBlob.includes(q)) {
        hits.push({
          type: 'Stop',
          tone: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
          title: ev.text || 'Stop',
          sub: `${day.shortDay || `Day ${dIdx + 1}`} · ${ev.time || ''}${ev.location ? ` · ${ev.location}` : ''}`,
          onSelect: () => {
            plannerHooks.requireUnlock(() => {
              plannerHooks.scrollToTimelineEvent(day.id, ev.id);
            }, {
              title: 'Unlock Schedule',
              reason: 'Enter your PIN or Password to jump to this stop.'
            });
          }
        });
      }
    });
  });

  if (!locked) {
    // 2. Search Booki Bookings
    (state.reservations || []).forEach((res) => {
      const blob = `${res.title || ''} ${res.provider || ''} ${res.location || ''} ${res.confirmationNumber || ''} ${res.notes || ''}`.toLowerCase();
      if (blob.includes(q)) {
        hits.push({
          type: 'Booki',
          tone: 'bg-amber-500/20 text-amber-200 border-amber-400/35',
          title: res.title || 'Booking',
          sub: [res.provider, res.confirmationNumber ? `#${res.confirmationNumber}` : '', res.location].filter(Boolean).join(' · '),
          onSelect: () => {
            plannerHooks.requireUnlock(() => {
              plannerHooks.scrollToReservationCard(res.id);
            }, {
              title: 'Unlock Booki',
              reason: 'Enter your PIN or Password to open Booki reservations.'
            });
          }
        });
      }
    });

    // 3. Search Budget Items & Travelers
    const homeCur = state.budget?.homeCurrency || 'USD';
    (state.budget?.items || []).forEach((item) => {
      const subText = (item.finalEntries || []).map((e) => e.detail).join(' ');
      const blob = `${item.label || ''} ${item.note || ''} ${subText}`.toLowerCase();
      if (blob.includes(q)) {
        hits.push({
          type: 'Budget',
          tone: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
          title: item.label || 'Expense',
          sub: `${formatMoney(item.estimated, item.currency || homeCur)} est.${item.note ? ` · ${item.note}` : ''}`,
          onSelect: () => {
            plannerHooks.requireUnlock(() => {
              appStore.budgetActiveTab = 'expenses';
              appStore.budgetSourceFilter = 'all';
              appStore.expandedBudgetIds.add(item.id);
              plannerHooks.setActiveTab('budget');
              plannerHooks.renderBudget();
              requestAnimationFrame(() => {
                const el = document.querySelector(`[data-budget-row-id="${item.id}"]`);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el.classList.remove('sync-jump-pulse');
                  void el.offsetWidth;
                  el.classList.add('sync-jump-pulse');
                }
              });
            }, {
              title: 'Unlock Budget',
              reason: 'Enter your PIN or Password to view Budget details.'
            });
          }
        });
      }
    });

    (state.budget?.travelers || []).forEach((trv) => {
      const blob = `${trv.name || ''} ${trv.address || ''} ${trv.dietary || ''} ${trv.gearNeeds || ''} ${trv.loyalty || ''}`.toLowerCase();
      if (blob.includes(q)) {
        hits.push({
          type: 'Traveler',
          tone: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
          title: trv.name,
          sub: [trv.group.toUpperCase(), trv.address || trv.dietary || trv.gearNeeds].filter(Boolean).join(' · '),
          onSelect: () => {
            plannerHooks.requireUnlock(() => {
              appStore.budgetActiveTab = 'travelers';
              plannerHooks.setActiveTab('budget');
              plannerHooks.renderBudget();
            }, {
              title: 'Unlock Travelers',
              reason: 'Enter your PIN or Password to view traveler profiles.'
            });
          }
        });
      }
    });

    // 4. Search Checklist Items
    (state.checklists || []).forEach((grp) => {
      (grp.items || []).forEach((it) => {
        if (String(it.text || '').toLowerCase().includes(q) || String(grp.title || '').toLowerCase().includes(q)) {
          hits.push({
            type: 'Pack',
            tone: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/35',
            title: it.text || grp.title,
            sub: `${grp.title} · ${it.done ? 'Packed ✓' : 'To Pack'}`,
            onSelect: () => {
              plannerHooks.setActiveTab('checklist');
            }
          });
        }
      });
    });
  }

  const shown = hits.slice(0, 10);
  const lockedNoticeHtml = locked ? `
    <button
      type="button"
      id="searchUnlockMoreBtn"
      class="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/14 hover:bg-amber-500/24 border border-amber-400/35 text-xs text-amber-100 transition-colors cursor-pointer"
    >
      <span class="inline-flex items-center gap-2 min-w-0">
        <span class="text-amber-300 shrink-0">${ICONS.lock}</span>
        <span class="truncate">Unlock to search Stops, Booki, Budget &amp; Checklist</span>
      </span>
      <span class="text-[10px] font-bold text-amber-200 shrink-0">Unlock →</span>
    </button>
  ` : '';

  if (shown.length === 0 && !locked) {
    resultsBox.innerHTML = `<div class="px-3 py-4 text-center text-xs text-white/50">No matches for "<strong class="text-white/80">${esc(rawQuery)}</strong>"</div>`;
    resultsBox.classList.remove('hidden');
    return;
  }

  resultsBox.innerHTML = (shown.length > 0 ? shown.map((h, idx) => `
    <button
      type="button"
      data-search-hit="${idx}"
      class="w-full text-left flex items-start gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
    >
      <span class="px-1.5 py-0.5 rounded-md border text-[9px] font-bold uppercase tracking-wider shrink-0 mt-0.5 ${h.tone}">${esc(h.type)}</span>
      <div class="min-w-0 flex-1">
        <div class="text-xs font-semibold text-white truncate">${esc(h.title)}</div>
        ${h.sub ? `<div class="text-[10px] text-white/55 truncate mt-0.5">${esc(h.sub)}</div>` : ''}
      </div>
    </button>
  `).join('') : `<div class="px-3 py-2 text-center text-[11px] text-white/50">No matching Dashboard days for "<strong class="text-white/80">${esc(rawQuery)}</strong>"</div>`) + lockedNoticeHtml;

  resultsBox.classList.remove('hidden');

  resultsBox.querySelectorAll('[data-search-hit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hit = shown[Number(btn.dataset.searchHit)];
      closeGlobalSearch();
      if (hit?.onSelect) hit.onSelect();
    });
  });

  document.getElementById('searchUnlockMoreBtn')?.addEventListener('click', () => {
    resultsBox.classList.add('hidden');
    plannerHooks.requireUnlock(() => {
      if (window.innerWidth < 640) {
        setMobileSearchOpen(true);
      }
      runGlobalSearch(rawQuery);
    }, {
      title: 'Unlock Full Search',
      reason: 'Enter your PIN or Password to search across Schedule, Booki, Budget & Checklist.'
    });
  });
}

/**
 * ============================================================================
 * 8. ONE-TIME EVENT BINDING & MASTER DASHBOARD RENDERER
 * ============================================================================
 */
function bindDashboardControlsOnce() {
  if (dashState.eventsBound) return;
  dashState.eventsBound = true;

  // Ensure Top 7-Day Forecast Drawer Starts Hidden
  setDashWeatherOpen(false);

  // Tap-to-Pause / Resume on Mobile & Desktop for Moving Hero Text Tickers
  ['heroTitleViewport', 'heroSubtitleViewport'].forEach((id) => {
    const vp = document.getElementById(id);
    vp?.addEventListener('click', () => {
      if (!vp.classList.contains('is-scrolling')) return;
      vp.classList.toggle('is-paused');
    });
  });

  // Clicking the Live Trip Stage Badge on Hero Opens My Trips Switcher
  document.getElementById('dashHeroStageBadge')?.addEventListener('click', () => {
    document.getElementById('switchTripsBtn')?.click();
  });

  // Hero Slideshow Controls
  document.getElementById('dashSlidePrev')?.addEventListener('click', () => {
    if (dashState.slides.length <= 1) return;
    dashState.autoPlay = false;
    dashState.slideIndex = (dashState.slideIndex - 1 + dashState.slides.length) % dashState.slides.length;
    stopHeroSlideshow();
    updateSlidePlayPauseUi();
    applyCurrentHeroSlide();
  });

  document.getElementById('dashSlideNext')?.addEventListener('click', () => {
    if (dashState.slides.length <= 1) return;
    dashState.autoPlay = false;
    dashState.slideIndex = (dashState.slideIndex + 1) % dashState.slides.length;
    stopHeroSlideshow();
    updateSlidePlayPauseUi();
    applyCurrentHeroSlide();
  });

  document.getElementById('dashSlidePlayPause')?.addEventListener('click', () => {
    dashState.autoPlay = !dashState.autoPlay;
    if (dashState.autoPlay) {
      startHeroSlideshowIfNeeded();
    } else {
      stopHeroSlideshow();
      updateSlidePlayPauseUi();
    }
  });

  // Mini 3D Carousel Arrows + Touch Swipe
  document.getElementById('dashMiniPrev')?.addEventListener('click', () => {
    setActiveCarouselIndex(appStore.activeCarouselIndex - 1);
  });
  document.getElementById('dashMiniNext')?.addEventListener('click', () => {
    setActiveCarouselIndex(appStore.activeCarouselIndex + 1);
  });

  const miniStage = document.getElementById('dashMiniCarouselStage');
  let touchX = 0;
  let touchY = 0;
  let singleTouch = false;
  miniStage?.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { singleTouch = false; return; }
    singleTouch = true;
    touchX = e.touches[0].clientX;
    touchY = e.touches[0].clientY;
  }, { passive: true });
  miniStage?.addEventListener('touchend', (e) => {
    if (!singleTouch || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    singleTouch = false;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setActiveCarouselIndex(appStore.activeCarouselIndex + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });

  // Weather Twin Card "7-Day" Button -> Opens/Closes Full 7-Day Forecast at the Top
  document.getElementById('dashToggleWeatherDrawerBtn')?.addEventListener('click', () => {
    setDashWeatherOpen(!dashState.weatherSectionOpen, { scrollIntoView: !dashState.weatherSectionOpen });
  });

  // Dotted Map Background Click -> Opens Full Mapify Tab (Ignores clicks on pins & mode toggle)
  document.getElementById('dashDottedMapContainer')?.addEventListener('click', (e) => {
    if (e.target.closest('[data-dash-map-control]')) return;
    plannerHooks.setActiveTab('mapify');
  });

  // Top-Right Traveler Avatars -> Gates Behind Optional Lock Before Opening Budget -> Travelers
  document.getElementById('topBarTravelerAvatars')?.addEventListener('click', () => {
    plannerHooks.requireUnlock(() => {
      appStore.budgetActiveTab = 'travelers';
      plannerHooks.setActiveTab('budget');
      plannerHooks.renderBudget();
    }, {
      title: 'Unlock Travelers',
      reason: 'Enter your PIN or Password to view Traveler profiles and Budget details.'
    });
  });

  // Global Search Wiring (Mobile Icon Toggle + Live Search Input)
  const searchToggleBtn = document.getElementById('globalSearchToggleBtn');
  const searchInput = document.getElementById('globalSearchInput');
  const searchClear = document.getElementById('globalSearchClear');

  searchToggleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const nextOpen = !dashState.mobileSearchOpen;
    setMobileSearchOpen(nextOpen, { focus: nextOpen });
  });

  searchInput?.addEventListener('input', (e) => runGlobalSearch(e.target.value));
  searchInput?.addEventListener('focus', (e) => {
    if (e.target.value.trim()) runGlobalSearch(e.target.value);
  });
  searchClear?.addEventListener('click', () => {
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    runGlobalSearch('');
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#globalSearchWrap')) {
      closeGlobalSearch();
    }
  });
}

export function renderDashboard() {
  bindDashboardControlsOnce();

  const state = appStore.state;
  if (!state) return;

  const days = state.days || [];
  const activeDay = days[appStore.activeCarouselIndex] || days[0] || null;
  const tripStats = analyzeTripTimeline(state);

  syncHeroForActiveDay(activeDay);
  updateDashboardClock();
  renderDashMiniSpotlight();
  renderDashWeatherTwinCard(activeDay);
  renderDashBookingTwinCard();
  renderDashDottedMap(tripStats);
  renderDashGoalsAndBadges(tripStats);
}

export function refreshMiniSpotlightLayout() {
  if (window.innerWidth >= 640 && dashState.mobileSearchOpen) {
    setMobileSearchOpen(false);
  }
  renderDashMiniSpotlight();
  refreshHeroLiveTickers();
}
