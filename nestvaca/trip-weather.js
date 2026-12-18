import {
  ICONS,
  appStore,
  esc,
  normalizeLocationCoords,
  scheduleDashboardRefresh
} from './trip-planner.js';

/**
 * Callback Registry (Connected by main.js to refresh Spotlight cards & strip when temps update)
 */
export const weatherHooks = {
  onWeatherUpdated: () => {}
};

export function registerWeatherHooks(overrides = {}) {
  Object.assign(weatherHooks, overrides);
}

/**
 * ============================================================================
 * LIVE ANIMATED 7-DAY WEATHER, VERIFIED LOCATION SEARCH & AUTO DAY/NIGHT SKY
 * ============================================================================
 */
const WEATHER_STORAGE_KEY = 'tripos_weather_cache_v4';
const WEATHER_CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes fresh cache

const US_STATE_NAMES = {
  AL: 'alabama', AK: 'alaska', AZ: 'arizona', AR: 'arkansas', CA: 'california',
  CO: 'colorado', CT: 'connecticut', DE: 'delaware', FL: 'florida', GA: 'georgia',
  HI: 'hawaii', ID: 'idaho', IL: 'illinois', IN: 'indiana', IA: 'iowa',
  KS: 'kansas', KY: 'kentucky', LA: 'louisiana', ME: 'maine', MD: 'maryland',
  MA: 'massachusetts', MI: 'michigan', MN: 'minnesota', MS: 'mississippi', MO: 'missouri',
  MT: 'montana', NE: 'nebraska', NV: 'nevada', NH: 'new hampshire', NJ: 'new jersey',
  NM: 'new mexico', NY: 'new york', NC: 'north carolina', ND: 'north dakota', OH: 'ohio',
  OK: 'oklahoma', OR: 'oregon', PA: 'pennsylvania', RI: 'rhode island', SC: 'south carolina',
  SD: 'south dakota', TN: 'tennessee', TX: 'texas', UT: 'utah', VT: 'vermont',
  VA: 'virginia', WA: 'washington', WV: 'west virginia', WI: 'wisconsin', WY: 'wyoming',
  DC: 'district of columbia'
};

const US_STATE_CODES = Object.fromEntries(
  Object.entries(US_STATE_NAMES).map(([code, name]) => [name, code])
);

const weatherCache = new Map();
const pendingWeatherRequests = new Map();
let weatherSyncRequestId = 0;
let lastRenderedWeatherContext = { day: null, weatherData: null, renderedIsNight: null };

function normalizeWeatherKey(locationName) {
  return String(locationName || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildWeatherCacheKey(locationName, coords = null) {
  const safeCoords = normalizeLocationCoords(coords);
  if (safeCoords) {
    return `coords:${safeCoords.lat.toFixed(3)},${safeCoords.lng.toFixed(3)}`;
  }
  const key = normalizeWeatherKey(locationName);
  return key ? `name:${key}` : '';
}

function loadWeatherCacheFromStorage() {
  try {
    const raw = window.localStorage?.getItem(WEATHER_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const maxRetainMs = 12 * 60 * 60 * 1000;
    const now = Date.now();
    Object.entries(parsed).forEach(([k, v]) => {
      if (v && v.fetchedAt && now - v.fetchedAt < maxRetainMs && Array.isArray(v.daily) && v.daily.length > 0) {
        weatherCache.set(k, v);
      }
    });
  } catch (err) {
    // Ignore storage read errors in restricted embeds
  }
}

function saveWeatherCacheToStorage() {
  try {
    const entries = Array.from(weatherCache.entries()).slice(-30);
    window.localStorage?.setItem(WEATHER_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch (err) {
    // Ignore storage quota errors
  }
}

loadWeatherCacheFromStorage();

function getCachedWeatherEntry(locationName, coords = null) {
  const key = buildWeatherCacheKey(locationName, coords);
  if (!key) return null;
  return weatherCache.get(key) || null;
}

function isLocalDaytimeNow() {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 19;
}

function parseIsoTimeToMinutes(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const match = isoStr.match(/T(\d{2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatIsoClock12h(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return '';
  const match = isoStr.match(/T(\d{2}):(\d{2})/);
  if (!match) return '';
  let h = Number(match[1]);
  const m = match[2];
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${period}`;
}

function getDestinationNowMinutes(utcOffsetSeconds) {
  if (!Number.isFinite(Number(utcOffsetSeconds))) return null;
  const destDate = new Date(Date.now() + Number(utcOffsetSeconds) * 1000);
  return destDate.getUTCHours() * 60 + destDate.getUTCMinutes();
}

function computeIsDaytime(weatherData) {
  if (
    weatherData &&
    Number.isFinite(weatherData.sunriseMinutes) &&
    Number.isFinite(weatherData.sunsetMinutes) &&
    Number.isFinite(weatherData.utcOffsetSeconds)
  ) {
    const nowMins = getDestinationNowMinutes(weatherData.utcOffsetSeconds);
    if (nowMins !== null) {
      return nowMins >= weatherData.sunriseMinutes && nowMins < weatherData.sunsetMinutes;
    }
  }
  if (typeof weatherData?.isDay === 'boolean') return weatherData.isDay;
  return isLocalDaytimeNow();
}

async function fetchWeatherJson(url, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function formatCoordSnippet(lat, lng) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lng).toFixed(2)}°${ew}`;
}

function buildLocationCandidate({ name, admin1 = '', admin2 = '', country = '', countryCode = '', lat, lng, population = 0, source = 'open-meteo' }) {
  const cleanName = String(name || '').trim();
  const cleanAdmin1 = String(admin1 || '').trim();
  const cleanAdmin2 = String(admin2 || '').trim();
  const cleanCountry = String(country || '').trim();
  const codeUpper = String(countryCode || '').trim().toUpperCase();
  const numLat = Number(lat);
  const numLng = Number(lng);

  if (!cleanName || !Number.isFinite(numLat) || !Number.isFinite(numLng)) return null;

  const isUS = codeUpper === 'US' || cleanCountry.toLowerCase() === 'united states';
  const stateAbbr = isUS ? (US_STATE_CODES[cleanAdmin1.toLowerCase()] || cleanAdmin1) : '';

  let label = cleanName;
  if (isUS && stateAbbr) {
    label = `${cleanName}, ${stateAbbr}`;
  } else if (cleanCountry && cleanCountry.toLowerCase() !== cleanName.toLowerCase()) {
    label = `${cleanName}, ${cleanCountry}`;
  } else if (cleanAdmin1 && cleanAdmin1.toLowerCase() !== cleanName.toLowerCase()) {
    label = `${cleanName}, ${cleanAdmin1}`;
  }

  const fullParts = [];
  const seenLow = new Set();
  [cleanName, cleanAdmin1, cleanCountry].forEach((part) => {
    const low = part.toLowerCase();
    if (part && !seenLow.has(low)) {
      seenLow.add(low);
      fullParts.push(part);
    }
  });
  const fullName = fullParts.join(', ');

  const regionParts = [];
  const regionSeen = new Set();
  [cleanAdmin2 && cleanAdmin2.toLowerCase() !== cleanName.toLowerCase() ? cleanAdmin2 : '', cleanAdmin1, cleanCountry].forEach((part) => {
    const low = part.toLowerCase();
    if (part && !regionSeen.has(low)) {
      regionSeen.add(low);
      regionParts.push(part);
    }
  });
  const regionText = regionParts.join(', ');
  const sublabel = [regionText, formatCoordSnippet(numLat, numLng)].filter(Boolean).join(' · ');

  return {
    name: cleanName,
    admin1: cleanAdmin1,
    admin2: cleanAdmin2,
    country: cleanCountry,
    countryCode: codeUpper || (isUS ? 'US' : ''),
    label,
    fullName,
    sublabel,
    lat: numLat,
    lng: numLng,
    population: Number(population) || 0,
    source,
    score: 0
  };
}

/**
 * Search Disambiguated Cities & Destinations for "Location (Live Temp)" Verification
 */
export async function searchWeatherLocations(rawQuery) {
  const cleaned = String(rawQuery || '').trim();
  if (cleaned.length < 2) return [];

  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  const primaryName = parts[0] || cleaned;
  const regionRaw = parts.slice(1).join(' ').replace(/\b\d{5}(?:-\d{4})?\b/g, '').trim();
  const regionUpper = regionRaw.toUpperCase();
  const regionExpanded = (US_STATE_NAMES[regionUpper] || regionRaw).toLowerCase();
  const primaryLow = primaryName.toLowerCase();

  const geo = await fetchWeatherJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(primaryName)}&count=10&language=en&format=json`
  );
  const rawResults = Array.isArray(geo?.results) ? geo.results : [];

  let candidates = rawResults
    .map((p) => buildLocationCandidate({
      name: p.name,
      admin1: p.admin1 || '',
      admin2: p.admin2 || '',
      country: p.country || '',
      countryCode: p.country_code || '',
      lat: p.latitude,
      lng: p.longitude,
      population: p.population || 0,
      source: 'open-meteo'
    }))
    .filter(Boolean);

  if (candidates.length < 3) {
    const photon = await fetchWeatherJson(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(cleaned)}&limit=6`
    );
    const features = Array.isArray(photon?.features) ? photon.features : [];
    features.forEach((f) => {
      const coords = f?.geometry?.coordinates;
      const prop = f?.properties || {};
      if (!Array.isArray(coords) || coords.length < 2) return;
      const cand = buildLocationCandidate({
        name: prop.name || prop.city || prop.town || prop.village || primaryName,
        admin1: prop.state || '',
        admin2: prop.county || '',
        country: prop.country || '',
        countryCode: prop.countrycode || '',
        lat: coords[1],
        lng: coords[0],
        population: 0,
        source: 'photon'
      });
      if (cand) candidates.push(cand);
    });
  }

  candidates.forEach((cand) => {
    let score = 0;
    const nameLow = cand.name.toLowerCase();
    const admin1Low = cand.admin1.toLowerCase();
    const admin2Low = cand.admin2.toLowerCase();
    const countryLow = cand.country.toLowerCase();
    const countryCodeLow = cand.countryCode.toLowerCase();

    if (nameLow === primaryLow) score += 45;
    else if (nameLow.startsWith(primaryLow)) score += 28;
    else if (nameLow.includes(primaryLow)) score += 14;

    if (regionExpanded) {
      if (admin1Low === regionExpanded) score += 90;
      else if (admin1Low && admin1Low.includes(regionExpanded)) score += 65;
      else if (countryLow === regionExpanded || countryCodeLow === regionExpanded) score += 75;
      else if (countryLow && countryLow.includes(regionExpanded)) score += 50;
      else if (admin2Low && admin2Low.includes(regionExpanded)) score += 40;
      else score -= 45;
    }

    if (cand.source === 'open-meteo') score += 8;
    if (cand.population > 0) {
      score += Math.min(20, Math.log10(cand.population + 1) * 3.2);
    }

    cand.score = score;
  });

  candidates.sort((a, b) => b.score - a.score);

  const unique = [];
  for (const cand of candidates) {
    if (regionExpanded && cand.score < 0 && unique.length > 0) continue;
    const duplicate = unique.some((u) => {
      const sameGeo = Math.abs(u.lat - cand.lat) < 0.05 && Math.abs(u.lng - cand.lng) < 0.05;
      const sameFull = u.fullName.toLowerCase() === cand.fullName.toLowerCase();
      return sameGeo || sameFull;
    });
    if (!duplicate) unique.push(cand);
    if (unique.length >= 6) break;
  }

  const labelCounts = new Map();
  unique.forEach((u) => {
    const k = u.label.toLowerCase();
    labelCounts.set(k, (labelCounts.get(k) || 0) + 1);
  });
  unique.forEach((u) => {
    if ((labelCounts.get(u.label.toLowerCase()) || 0) > 1 && u.admin1) {
      const extra = u.countryCode === 'US' ? (u.admin2 || u.admin1) : u.admin1;
      if (extra && !u.label.toLowerCase().includes(extra.toLowerCase())) {
        u.label = `${u.name}, ${extra}${u.countryCode ? `, ${u.countryCode}` : ''}`;
      }
    }
  });

  return unique;
}

/**
 * Verify a Typed Weather Location — Flags Ambiguous City Names Instead of Guessing
 */
export async function verifyWeatherLocation(rawQuery) {
  const cleaned = String(rawQuery || '').trim();
  if (cleaned.length < 2) {
    return {
      verified: false,
      ambiguous: false,
      matches: [],
      best: null,
      message: 'Enter a city or destination name first.'
    };
  }

  const matches = await searchWeatherLocations(cleaned);
  if (matches.length === 0) {
    return {
      verified: false,
      ambiguous: false,
      matches: [],
      best: null,
      message: 'Location not found — try including the state or country (e.g. "Springfield, IL" or "Paris, France").'
    };
  }

  if (matches.length === 1) {
    return {
      verified: true,
      ambiguous: false,
      matches,
      best: matches[0],
      message: `Verified: ${matches[0].fullName}`
    };
  }

  const normQuery = normalizeWeatherKey(cleaned);
  const exactFullOrLabel = matches.find(
    (m) => normalizeWeatherKey(m.fullName) === normQuery || normalizeWeatherKey(m.label) === normQuery
  );
  if (exactFullOrLabel) {
    return {
      verified: true,
      ambiguous: false,
      matches,
      best: exactFullOrLabel,
      message: `Verified: ${exactFullOrLabel.fullName}`
    };
  }

  const hasRegionHint = cleaned.includes(',');
  const top = matches[0];
  const second = matches[1];
  const clearWinner = hasRegionHint && (top.score - second.score >= 25);

  if (clearWinner) {
    return {
      verified: true,
      ambiguous: false,
      matches,
      best: top,
      message: `Verified: ${top.fullName}`
    };
  }

  return {
    verified: false,
    ambiguous: true,
    matches,
    best: null,
    message: `Multiple locations match "${cleaned}". Select the exact one below so weather stays accurate.`
  };
}

/**
 * Reusable Verified Weather Location Picker (Used in Add/Edit Day & Create New Trip Modals)
 */
export function attachVerifiedLocationPicker({
  inputId,
  verifyBtnId,
  suggestionsId,
  statusId,
  initialLocation = '',
  initialFullName = '',
  initialCoords = null
}) {
  const inputEl = document.getElementById(inputId);
  const verifyBtn = document.getElementById(verifyBtnId);
  const suggestionsBox = document.getElementById(suggestionsId);
  const statusEl = document.getElementById(statusId);

  const safeCoords = normalizeLocationCoords(initialCoords);
  let verifiedSelection = (safeCoords && String(initialLocation || '').trim())
    ? {
        label: String(initialLocation).trim(),
        fullName: String(initialFullName || initialLocation).trim(),
        coords: safeCoords
      }
    : null;

  let suggestTimer = null;
  let suggestReqId = 0;

  function setStatus(htmlText, tone = 'muted') {
    if (!statusEl) return;
    const toneClass = tone === 'ok'
      ? 'text-emerald-300 font-medium'
      : tone === 'warn'
        ? 'text-amber-300 font-medium'
        : tone === 'error'
          ? 'text-rose-300 font-medium'
          : 'text-white/50';
    statusEl.className = `text-[11px] leading-snug ${toneClass}`;
    statusEl.innerHTML = htmlText;
  }

  function syncBorderState() {
    if (!inputEl) return;
    inputEl.classList.toggle('border-emerald-400/50', Boolean(verifiedSelection));
    inputEl.classList.toggle('border-sky-400/30', !verifiedSelection);
  }

  function applyVerifiedChoice(choice) {
    verifiedSelection = {
      label: choice.label,
      fullName: choice.fullName || choice.label,
      coords: { lat: Number(choice.lat), lng: Number(choice.lng) }
    };
    if (inputEl) inputEl.value = verifiedSelection.label;
    if (suggestionsBox) {
      suggestionsBox.classList.add('hidden');
      suggestionsBox.innerHTML = '';
    }
    syncBorderState();
    setStatus(
      `✓ Verified: ${esc(verifiedSelection.fullName)} <span class="text-emerald-200/70">(${esc(formatCoordSnippet(verifiedSelection.coords.lat, verifiedSelection.coords.lng))})</span>`,
      'ok'
    );
  }

  function renderSuggestions(list) {
    if (!suggestionsBox) return;
    if (!Array.isArray(list) || list.length === 0) {
      suggestionsBox.classList.add('hidden');
      suggestionsBox.innerHTML = '';
      return;
    }

    suggestionsBox.innerHTML = list.map((item, idx) => `
      <button
        type="button"
        data-wloc-sug="${idx}"
        class="w-full text-left flex items-start gap-2.5 px-3 py-2 rounded-xl hover:bg-sky-500/20 border border-transparent hover:border-sky-400/35 transition-all cursor-pointer"
      >
        <span class="text-sky-300 mt-0.5 shrink-0">${ICONS.pin}</span>
        <div class="min-w-0 flex-1">
          <div class="text-xs font-semibold text-white truncate">${esc(item.label)}</div>
          ${item.sublabel ? `<div class="text-[10px] text-white/55 truncate">${esc(item.sublabel)}</div>` : ''}
        </div>
        ${item.countryCode ? `<span class="px-1.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-[9px] font-bold text-sky-200 shrink-0">${esc(item.countryCode)}</span>` : ''}
      </button>
    `).join('');

    suggestionsBox.classList.remove('hidden');

    suggestionsBox.querySelectorAll('[data-wloc-sug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = list[Number(btn.dataset.wlocSug)];
        if (picked) applyVerifiedChoice(picked);
      });
    });
  }

  async function runVerify() {
    const val = inputEl?.value.trim() || '';
    if (!val) {
      setStatus('Enter a city or destination name first.', 'warn');
      inputEl?.focus();
      return { ok: false, reason: 'empty' };
    }

    clearTimeout(suggestTimer);
    suggestReqId++;

    if (verifyBtn) {
      verifyBtn.disabled = true;
      verifyBtn.textContent = 'Checking…';
    }
    setStatus('Verifying exact location & coordinates…', 'muted');

    const res = await verifyWeatherLocation(val);

    if (verifyBtn) {
      verifyBtn.disabled = false;
      verifyBtn.textContent = 'Verify';
    }

    if (res.verified && res.best) {
      applyVerifiedChoice(res.best);
      return { ok: true, ...verifiedSelection };
    }

    if (res.ambiguous && res.matches.length > 0) {
      verifiedSelection = null;
      syncBorderState();
      renderSuggestions(res.matches);
      setStatus(`⚠ ${esc(res.message)}`, 'warn');
      return { ok: false, reason: 'ambiguous' };
    }

    verifiedSelection = null;
    syncBorderState();
    renderSuggestions([]);
    setStatus(`✕ ${esc(res.message)}`, 'error');
    return { ok: false, reason: 'not_found' };
  }

  inputEl?.addEventListener('input', () => {
    const val = inputEl.value.trim();
    verifiedSelection = null;
    syncBorderState();
    clearTimeout(suggestTimer);

    if (val.length < 2) {
      renderSuggestions([]);
      setStatus('Type a city or destination, then pick a match or click Verify.', 'muted');
      return;
    }

    setStatus('Searching exact locations…', 'muted');
    const reqId = ++suggestReqId;
    suggestTimer = setTimeout(async () => {
      const results = await searchWeatherLocations(val);
      if (reqId !== suggestReqId) return;
      if (results.length > 0) {
        renderSuggestions(results);
        setStatus('Select the exact location below or click Verify.', 'muted');
      } else {
        renderSuggestions([]);
        setStatus('No instant matches yet — include state or country, then click Verify.', 'warn');
      }
    }, 320);
  });

  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runVerify();
    }
  });

  verifyBtn?.addEventListener('click', () => {
    runVerify();
  });

  syncBorderState();
  if (verifiedSelection) {
    setStatus(
      `✓ Verified: ${esc(verifiedSelection.fullName)} <span class="text-emerald-200/70">(${esc(formatCoordSnippet(verifiedSelection.coords.lat, verifiedSelection.coords.lng))})</span>`,
      'ok'
    );
  } else if (String(initialLocation || '').trim()) {
    setStatus('Click Verify or pick a suggestion to lock exact coordinates for live weather.', 'warn');
  }

  return {
    getSelection: () => verifiedSelection,
    async ensureVerified() {
      const val = inputEl?.value.trim() || '';
      if (!val) {
        setStatus('Please enter and verify a location.', 'error');
        inputEl?.focus();
        return { ok: false, reason: 'empty' };
      }
      if (verifiedSelection && verifiedSelection.label.toLowerCase() === val.toLowerCase()) {
        return { ok: true, ...verifiedSelection };
      }
      return await runVerify();
    }
  };
}

async function resolveWeatherCoords(locationName) {
  const matches = await searchWeatherLocations(locationName);
  if (matches.length === 0) return null;
  return {
    lat: matches[0].lat,
    lng: matches[0].lng,
    resolvedName: matches[0].name
  };
}

export function getAnimatedWeatherSvg(code, sizeClass = 'w-8 h-8', isNight = false) {
  if (code === 0) {
    if (isNight) {
      return `
        <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_10px_rgba(191,219,254,0.55)]">
          <circle cx="17" cy="18" r="11" fill="rgba(129,140,248,0.18)" class="origin-center animate-sunPulse" />
          <path d="M23.8 22.8A8.6 8.6 0 0 1 13.2 12.2a8.6 8.6 0 1 0 10.6 10.6Z" fill="#fef9c3" stroke="#e0f2fe" stroke-width="0.9" class="origin-center animate-moonFloat" />
          <circle cx="25.8" cy="10.2" r="1.4" fill="#ffffff" class="origin-center animate-starTwinkle" />
          <circle cx="29.4" cy="15.4" r="1.0" fill="#bae6fd" style="animation-delay:0.7s" class="origin-center animate-starTwinkle" />
          <circle cx="10.2" cy="9.4" r="1.0" fill="#e0f2fe" style="animation-delay:1.3s" class="origin-center animate-starTwinkle" />
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_10px_rgba(251,191,36,0.55)]">
        <circle cx="18" cy="18" r="11" fill="rgba(251,191,36,0.2)" class="origin-center animate-sunPulse" />
        <g stroke="#fcd34d" stroke-width="2.1" stroke-linecap="round" class="origin-center animate-sunSpin">
          <line x1="18" y1="3.5" x2="18" y2="6.8" />
          <line x1="18" y1="29.2" x2="18" y2="32.5" />
          <line x1="3.5" y1="18" x2="6.8" y2="18" />
          <line x1="29.2" y1="18" x2="32.5" y2="18" />
          <line x1="7.7" y1="7.7" x2="10.1" y2="10.1" />
          <line x1="25.9" y1="25.9" x2="28.3" y2="28.3" />
          <line x1="28.3" y1="7.7" x2="25.9" y2="10.1" />
          <line x1="10.1" y1="25.9" x2="7.7" y2="28.3" />
        </g>
        <circle cx="18" cy="18" r="6.6" fill="#fbbf24" stroke="#fef08a" stroke-width="1.2" class="origin-center animate-sunPulse" />
      </svg>
    `;
  }

  if (code === 1 || code === 2) {
    if (isNight) {
      return `
        <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_8px_rgba(147,197,253,0.4)]">
          <circle cx="9" cy="8.5" r="1.1" fill="#e0f2fe" class="origin-center animate-starTwinkle" />
          <path d="M18.6 15.2a5.8 5.8 0 0 1-7.2-7.2 5.8 5.8 0 1 0 7.2 7.2Z" fill="#fef3c7" class="origin-[14px_12px] animate-moonFloat" />
          <path d="M12.5 27.5h13.5a5.5 5.5 0 0 0 .8-10.94A7.5 7.5 0 0 0 12.4 14.8a5 5 0 0 0 .1 12.7Z" fill="rgba(186,208,236,0.9)" stroke="rgba(224,242,254,0.55)" stroke-width="1.2" class="animate-cloudDrift" />
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_8px_rgba(251,191,36,0.35)]">
        <g class="origin-[13px_13px] animate-sunSpin" stroke="#fcd34d" stroke-width="1.7" stroke-linecap="round">
          <line x1="13" y1="3.5" x2="13" y2="6" />
          <line x1="3.5" y1="13" x2="6" y2="13" />
          <line x1="6.3" y1="6.3" x2="8.1" y2="8.1" />
          <line x1="19.7" y1="6.3" x2="17.9" y2="8.1" />
        </g>
        <circle cx="13" cy="13" r="5" fill="#fbbf24" class="origin-[13px_13px] animate-sunPulse" />
        <path d="M12.5 27.5h13.5a5.5 5.5 0 0 0 .8-10.94A7.5 7.5 0 0 0 12.4 14.8a5 5 0 0 0 .1 12.7Z" fill="rgba(241,245,249,0.92)" stroke="rgba(255,255,255,0.65)" stroke-width="1.2" class="animate-cloudDrift" />
      </svg>
    `;
  }

  if (code >= 95) {
    return `
      <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_10px_rgba(250,204,21,0.45)]">
        <path d="M10 22h16a5 5 0 0 0 .6-9.96A7 7 0 0 0 13 10.6a4.8 4.8 0 0 0-3 11.4Z" fill="${isNight ? 'rgba(100,116,139,0.92)' : 'rgba(148,163,184,0.9)'}" stroke="rgba(226,232,240,0.6)" stroke-width="1.2" class="animate-cloudDrift" />
        <polygon points="18.5,20 14,27 17.8,27 16,33.5 23,24.8 19,24.8" fill="#fde047" class="animate-stormFlash" />
        <line x1="11.5" y1="24" x2="10.2" y2="28" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" class="animate-rainFall" />
        <line x1="24.5" y1="24" x2="23.2" y2="28" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" style="animation-delay:0.45s" class="animate-rainFall" />
      </svg>
    `;
  }

  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return `
      <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_8px_rgba(186,230,253,0.5)]">
        <path d="M10 22h16a5 5 0 0 0 .6-9.96A7 7 0 0 0 13 10.6a4.8 4.8 0 0 0-3 11.4Z" fill="${isNight ? 'rgba(186,214,242,0.9)' : 'rgba(224,242,254,0.92)'}" stroke="rgba(186,230,253,0.75)" stroke-width="1.2" class="animate-cloudDrift" />
        <circle cx="12.5" cy="25.5" r="1.6" fill="#e0f2fe" class="animate-rainFall" />
        <circle cx="18.5" cy="26.5" r="1.8" fill="#bae6fd" style="animation-delay:0.35s" class="animate-rainFall" />
        <circle cx="24" cy="25.5" r="1.5" fill="#e0f2fe" style="animation-delay:0.7s" class="animate-rainFall" />
      </svg>
    `;
  }

  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return `
      <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_8px_rgba(56,189,248,0.45)]">
        <path d="M10 21.5h16a5 5 0 0 0 .6-9.96A7 7 0 0 0 13 10.1a4.8 4.8 0 0 0-3 11.4Z" fill="${isNight ? 'rgba(148,174,206,0.9)' : 'rgba(203,213,225,0.9)'}" stroke="rgba(186,230,253,0.65)" stroke-width="1.2" class="animate-cloudDrift" />
        <line x1="12.5" y1="23.5" x2="11" y2="28" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" class="animate-rainFall" />
        <line x1="18.5" y1="23.5" x2="17" y2="28" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round" style="animation-delay:0.35s" class="animate-rainFall" />
        <line x1="24.5" y1="23.5" x2="23" y2="28" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" style="animation-delay:0.7s" class="animate-rainFall" />
      </svg>
    `;
  }

  return `
    <svg viewBox="0 0 36 36" fill="none" class="${sizeClass} overflow-visible drop-shadow-[0_0_8px_rgba(148,163,184,0.35)]">
      <path d="M14 21h12.5a4.2 4.2 0 0 0 .5-8.35A5.8 5.8 0 0 0 15.8 11.5a4 4 0 0 0-1.8 9.5Z" fill="${isNight ? 'rgba(100,116,139,0.62)' : 'rgba(148,163,184,0.55)'}" />
      <path d="M9.5 26h15.5a5 5 0 0 0 .6-9.96A7 7 0 0 0 12.2 14.6a4.8 4.8 0 0 0-2.7 11.4Z" fill="${isNight ? 'rgba(176,196,222,0.88)' : 'rgba(226,232,240,0.92)'}" stroke="rgba(255,255,255,0.55)" stroke-width="1.2" class="animate-cloudDrift" />
    </svg>
  `;
}

export function weatherCodeToMeta(code, isNight = false) {
  if (code === 0) return { desc: isNight ? 'Clear Night' : 'Clear Sky', tone: 'sunny', icon: getAnimatedWeatherSvg(code, 'w-5 h-5', isNight) };
  if (code === 1 || code === 2) return { desc: isNight ? 'Partly Cloudy Night' : 'Partly Cloudy', tone: 'partly', icon: getAnimatedWeatherSvg(code, 'w-5 h-5', isNight) };
  if (code === 3 || (code >= 45 && code <= 48)) return { desc: 'Cloudy', tone: 'cloudy', icon: getAnimatedWeatherSvg(code, 'w-5 h-5', isNight) };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { desc: 'Rain Showers', tone: 'rain', icon: getAnimatedWeatherSvg(code, 'w-5 h-5', isNight) };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { desc: 'Snow Flurries', tone: 'snow', icon: getAnimatedWeatherSvg(code, 'w-5 h-5', isNight) };
  if (code >= 95) return { desc: 'Thunderstorm', tone: 'storm', icon: getAnimatedWeatherSvg(code, 'w-5 h-5', isNight) };
  return { desc: isNight ? 'Clear Night' : 'Mild & Clear', tone: 'sunny', icon: getAnimatedWeatherSvg(0, 'w-5 h-5', isNight) };
}

export function buildFallback7DayForecast(baseTempStr = '72°F') {
  const baseNum = parseInt(String(baseTempStr), 10) || 72;
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const sampleCodes = [0, 1, 0, 2, 0, 1, 0];
  const offsets = [0, 2, -1, -3, 1, 3, 0];
  const now = new Date();
  return sampleCodes.map((code, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() + idx);
    const max = baseNum + offsets[idx];
    const min = max - 16;
    return {
      dayLabel: idx === 0 ? 'Today' : dayNames[d.getDay()],
      dateLabel: `${monthNames[d.getMonth()]} ${d.getDate()}`,
      code,
      max,
      min,
      precip: code >= 2 ? 15 : 0,
      desc: weatherCodeToMeta(code, false).desc
    };
  });
}

export async function fetchLiveWeatherForLocation(locationName, coordsOrForce = null, forceRefresh = false) {
  let verifiedCoords = null;
  let force = Boolean(forceRefresh);

  if (typeof coordsOrForce === 'boolean') {
    force = coordsOrForce;
  } else {
    verifiedCoords = normalizeLocationCoords(coordsOrForce);
  }

  const key = buildWeatherCacheKey(locationName, verifiedCoords);
  if (!key) return null;

  const existing = weatherCache.get(key);
  if (!force && existing && Date.now() - existing.fetchedAt < WEATHER_CACHE_TTL_MS) {
    return existing;
  }

  if (pendingWeatherRequests.has(key)) {
    return pendingWeatherRequests.get(key);
  }

  const requestPromise = (async () => {
    try {
      const coords = verifiedCoords || await resolveWeatherCoords(locationName);
      if (!coords) return existing || null;

      const wData = await fetchWeatherJson(
        `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&temperature_unit=fahrenheit&wind_speed_unit=mph&forecast_days=7&timezone=auto`
      );
      if (!wData) return existing || null;

      const tempVal = Math.round(wData?.current?.temperature_2m);
      const code = Number.isFinite(Number(wData?.current?.weather_code)) ? Number(wData.current.weather_code) : 0;
      if (!Number.isFinite(tempVal)) return existing || null;

      const utcOffsetSeconds = Number.isFinite(Number(wData?.utc_offset_seconds))
        ? Number(wData.utc_offset_seconds)
        : null;
      const sunriseIso = wData?.daily?.sunrise?.[0] || '';
      const sunsetIso = wData?.daily?.sunset?.[0] || '';
      const sunrise = formatIsoClock12h(sunriseIso);
      const sunset = formatIsoClock12h(sunsetIso);
      const sunriseMinutes = parseIsoTimeToMinutes(sunriseIso);
      const sunsetMinutes = parseIsoTimeToMinutes(sunsetIso);

      const isDay = wData?.current?.is_day !== undefined
        ? Number(wData.current.is_day) === 1
        : isLocalDaytimeNow();
      const humidity = Math.round(wData?.current?.relative_humidity_2m ?? 0);
      const wind = Math.round(wData?.current?.wind_speed_10m ?? 0);

      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const dailyTimes = wData?.daily?.time || [];
      const daily = dailyTimes.slice(0, 7).map((isoDate, idx) => {
        const [yr, mo, da] = String(isoDate).split('-').map(Number);
        const dt = new Date(yr, (mo || 1) - 1, da || 1);
        const dCode = wData?.daily?.weather_code?.[idx] ?? code;
        const max = Math.round(wData?.daily?.temperature_2m_max?.[idx] ?? tempVal);
        const min = Math.round(wData?.daily?.temperature_2m_min?.[idx] ?? (tempVal - 14));
        const precip = Math.round(wData?.daily?.precipitation_probability_max?.[idx] ?? 0);
        return {
          dayLabel: idx === 0 ? 'Today' : dayNames[dt.getDay()],
          dateLabel: `${monthNames[dt.getMonth()]} ${dt.getDate()}`,
          code: dCode,
          max,
          min,
          precip,
          desc: weatherCodeToMeta(dCode, false).desc
        };
      });

      const result = {
        temp: `${tempVal}°F`,
        code,
        isDay,
        utcOffsetSeconds,
        sunrise,
        sunset,
        sunriseMinutes,
        sunsetMinutes,
        humidity,
        wind,
        daily: daily.length === 7 ? daily : buildFallback7DayForecast(`${tempVal}°F`),
        fetchedAt: Date.now()
      };

      weatherCache.set(key, result);
      saveWeatherCacheToStorage();
      return result;
    } catch (err) {
      return existing || null;
    } finally {
      pendingWeatherRequests.delete(key);
    }
  })();

  pendingWeatherRequests.set(key, requestPromise);
  return requestPromise;
}

export function renderSevenDayWeather(day, weatherData) {
  const locName = day?.location || 'California';
  const activeCode = weatherData?.code ?? 0;
  const isNight = !computeIsDaytime(weatherData);

  lastRenderedWeatherContext = { day, weatherData, renderedIsNight: isNight };

  const meta = weatherCodeToMeta(activeCode, isNight);
  const daily = weatherData?.daily?.length ? weatherData.daily : buildFallback7DayForecast(day?.temp || '72°F');

  // Share live weather + destination timezone with Dashboard Twin Card & Local Time Clock
  appStore.activeWeatherData = {
    dayId: day?.id || '',
    location: locName,
    temp: weatherData?.temp || day?.temp || '--°F',
    code: activeCode,
    isNight,
    utcOffsetSeconds: Number.isFinite(Number(weatherData?.utcOffsetSeconds))
      ? Number(weatherData.utcOffsetSeconds)
      : null,
    sunrise: weatherData?.sunrise || '',
    sunset: weatherData?.sunset || '',
    humidity: weatherData?.humidity ?? null,
    wind: weatherData?.wind ?? null,
    daily,
    isLive: Boolean(weatherData)
  };
  scheduleDashboardRefresh();

  const locTag = document.getElementById('weatherLocationTag');
  const tempLarge = document.getElementById('weatherCurrentTempLarge');
  const condEl = document.getElementById('weatherCurrentCondition');
  const currentIconEl = document.getElementById('weatherCurrentIcon');
  const dayNightBadge = document.getElementById('weatherDayNightBadge');
  const dayNightDot = document.getElementById('weatherDayNightDot');
  const dayNightLabel = document.getElementById('weatherDayNightLabel');
  const telemetryEl = document.getElementById('weatherTelemetryPills');
  const gridEl = document.getElementById('sevenDayGrid');
  const aura1 = document.getElementById('weatherAura');
  const aura2 = document.getElementById('weatherAuraSecondary');
  const weatherScene = document.getElementById('weatherScene');

  if (!gridEl) return;

  if (locTag) {
    locTag.textContent = locName;
    locTag.title = day?.locationFullName || locName;
  }
  if (tempLarge) tempLarge.textContent = weatherData?.temp || day?.temp || '72°F';
  if (condEl) {
    condEl.textContent = weatherData
      ? meta.desc
      : (isNight ? 'Night Outlook' : '7-Day Outlook');
  }

  if (currentIconEl) {
    currentIconEl.innerHTML = getAnimatedWeatherSvg(activeCode, 'w-8 h-8', isNight);
  }

  if (dayNightBadge && dayNightDot && dayNightLabel) {
    dayNightBadge.className = isNight
      ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-400/20 border border-indigo-300/40 text-indigo-100 select-none transition-colors duration-500'
      : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400/20 border border-amber-300/35 text-amber-100 select-none transition-colors duration-500';
    dayNightDot.className = isNight
      ? 'w-1.5 h-1.5 rounded-full bg-indigo-300 shadow-[0_0_8px_rgba(165,180,252,0.9)]'
      : 'w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]';
    dayNightLabel.textContent = isNight ? 'Night' : 'Day';
  }

  if (weatherScene) {
    weatherScene.className = `weather-scene weather-scene--${meta.tone} ${isNight ? 'weather-scene--night' : 'weather-scene--day'} absolute inset-0 pointer-events-none`;
  }

  const auraColors = isNight
    ? ({
        sunny: ['bg-indigo-400/25', 'bg-sky-500/18'],
        partly: ['bg-indigo-400/22', 'bg-blue-500/18'],
        cloudy: ['bg-slate-400/18', 'bg-indigo-500/18'],
        rain: ['bg-sky-500/22', 'bg-indigo-600/24'],
        snow: ['bg-sky-200/20', 'bg-indigo-400/20'],
        storm: ['bg-violet-500/28', 'bg-indigo-500/22']
      }[meta.tone] || ['bg-indigo-400/20', 'bg-sky-500/15'])
    : ({
        sunny: ['bg-amber-400/20', 'bg-orange-400/15'],
        partly: ['bg-amber-300/18', 'bg-sky-400/18'],
        cloudy: ['bg-slate-300/15', 'bg-sky-400/15'],
        rain: ['bg-sky-400/22', 'bg-indigo-500/20'],
        snow: ['bg-cyan-200/20', 'bg-sky-300/20'],
        storm: ['bg-violet-500/22', 'bg-amber-400/18']
      }[meta.tone] || ['bg-amber-400/15', 'bg-sky-400/15']);

  if (aura1) aura1.className = `pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full ${auraColors[0]} blur-3xl transition-colors duration-700`;
  if (aura2) aura2.className = `pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full ${auraColors[1]} blur-3xl transition-colors duration-700`;

  const today = daily[0];
  const pills = [];
  if (today) pills.push(`H: ${today.max}° · L: ${today.min}°`);
  if (weatherData?.humidity) pills.push(`Humidity ${weatherData.humidity}%`);
  if (weatherData?.wind) pills.push(`Wind ${weatherData.wind} mph`);
  if (isNight && weatherData?.sunrise) pills.push(`Sunrise ${weatherData.sunrise}`);
  else if (!isNight && weatherData?.sunset) pills.push(`Sunset ${weatherData.sunset}`);

  if (telemetryEl) {
    telemetryEl.innerHTML = pills.map((p) => `
      <span class="px-2.5 py-1 rounded-full bg-black/30 border border-white/10 font-medium tabular-nums">${esc(p)}</span>
    `).join('');
  }

  const weekMin = Math.min(...daily.map((d) => d.min));
  const weekMax = Math.max(...daily.map((d) => d.max));
  const span = Math.max(1, weekMax - weekMin);

  gridEl.innerHTML = daily.map((d, idx) => {
    const isToday = idx === 0;
    const leftPct = Math.round(((d.min - weekMin) / span) * 100);
    const widthPct = Math.max(18, Math.round(((d.max - d.min) / span) * 100));
    const clampedWidth = Math.min(100 - leftPct, widthPct);
    const cardIsNight = isToday && isNight;

    return `
      <div
        class="group/wday relative rounded-2xl p-3 sm:p-3.5 border backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 animate-fadeUp ${
          isToday
            ? (isNight
                ? 'bg-gradient-to-b from-indigo-400/20 to-sky-500/14 border-indigo-300/45 shadow-lg shadow-indigo-950/50'
                : 'bg-gradient-to-b from-white/18 to-sky-500/12 border-sky-300/40 shadow-lg shadow-sky-950/40')
            : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 hover:border-white/25'
        }"
        style="animation-delay: ${idx * 45}ms;"
      >
        <div class="flex items-center justify-between gap-1">
          <div>
            <div class="text-xs font-bold tracking-wide ${isToday ? 'text-sky-200' : 'text-white'}">${esc(d.dayLabel)}</div>
            <div class="text-[10px] text-white/50">${esc(d.dateLabel)}</div>
          </div>
          ${d.precip > 0 ? `
            <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-sky-500/20 border border-sky-400/30 text-sky-200 tabular-nums">${d.precip}%</span>
          ` : ''}
        </div>

        <div class="my-2.5 flex items-center justify-center transition-transform duration-300 group-hover/wday:scale-110">
          ${getAnimatedWeatherSvg(d.code, 'w-10 h-10', cardIsNight)}
        </div>

        <div class="text-[10px] text-center text-white/65 truncate mb-2">${esc(cardIsNight ? weatherCodeToMeta(d.code, true).desc : d.desc)}</div>

        <div class="space-y-1">
          <div class="relative h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
            <div
              class="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-400 origin-left animate-weatherBarGrow"
              style="left: ${leftPct}%; width: ${clampedWidth}%; animation-delay: ${120 + idx * 45}ms;"
            ></div>
          </div>
          <div class="flex items-center justify-between text-xs tabular-nums">
            <span class="text-white/55 font-medium">${d.min}°</span>
            <span class="text-white font-bold">${d.max}°</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

export function refreshWeatherDayNightAuto() {
  const { day, weatherData, renderedIsNight } = lastRenderedWeatherContext;
  if (!day) return;
  const nextIsNight = !computeIsDaytime(weatherData);
  if (renderedIsNight !== null && nextIsNight !== renderedIsNight) {
    renderSevenDayWeather(day, weatherData);
  }
}

export function setWeatherPanelExpanded(expanded) {
  appStore.weatherPanelExpanded = expanded;
  const wrap = document.getElementById('sevenDayGridWrap');
  const label = document.getElementById('toggleWeatherLabel');
  const chev = document.getElementById('toggleWeatherChevron');
  const btn = document.getElementById('toggleWeatherForecastBtn');
  if (!wrap) return;
  wrap.classList.toggle('hidden', !expanded);
  if (label) label.textContent = expanded ? 'Hide' : 'Show 7-Day';
  if (chev) chev.classList.toggle('rotate-180', expanded);
  if (btn) btn.setAttribute('aria-expanded', String(expanded));
}

export async function syncLiveWeatherForActiveDay() {
  const day = appStore.state.days[appStore.activeCarouselIndex] || appStore.state.days[0];
  if (!day) return;

  const reqId = ++weatherSyncRequestId;
  const targetDayId = day.id;
  const targetLocKey = buildWeatherCacheKey(day.location, day.locationCoords);

  const cached = getCachedWeatherEntry(day.location, day.locationCoords);
  if (cached) {
    day.temp = cached.temp;
    renderSevenDayWeather(day, cached);
    weatherHooks.onWeatherUpdated();
  } else {
    renderSevenDayWeather(day, null);
  }

  const isFresh = cached && Date.now() - cached.fetchedAt < WEATHER_CACHE_TTL_MS;
  if (isFresh) return;

  const live = await fetchLiveWeatherForLocation(day.location, day.locationCoords);
  if (!live) return;

  day.temp = live.temp;

  const currentDay = appStore.state.days[appStore.activeCarouselIndex] || appStore.state.days[0];
  if (
    reqId === weatherSyncRequestId &&
    currentDay &&
    currentDay.id === targetDayId &&
    buildWeatherCacheKey(currentDay.location, currentDay.locationCoords) === targetLocKey
  ) {
    renderSevenDayWeather(currentDay, live);
  }
  weatherHooks.onWeatherUpdated();
}

export async function prefetchAllDaysWeather() {
  syncLiveWeatherForActiveDay();

  const activeDay = appStore.state.days[appStore.activeCarouselIndex] || appStore.state.days[0];
  const otherDays = appStore.state.days.filter((d) => d && d.id !== activeDay?.id);
  if (otherDays.length === 0) return;

  let anyUpdated = false;
  await Promise.all(
    otherDays.map(async (d) => {
      const live = await fetchLiveWeatherForLocation(d.location, d.locationCoords);
      if (live && d.temp !== live.temp) {
        d.temp = live.temp;
        anyUpdated = true;
      }
    })
  );

  if (anyUpdated) {
    weatherHooks.onWeatherUpdated();
  }
}