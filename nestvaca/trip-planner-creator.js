import {
  ICONS,
  TRIP_STAGE_ORDER,
  TRIP_STAGE_META,
  CUSTOM_CATEGORY_THEMES,
  CUSTOM_CATEGORY_ICON_OPTIONS,
  CUSTOM_CATEGORY_ANIM_OPTIONS,
  appStore,
  plannerHooks,
  uid,
  esc,
  normalizeLocationCoords,
  resolveCategoryKey,
  getAllCategories,
  getCategoryMeta,
  normalizeTripStage,
  getTripStageMeta,
  renderTripStageBadgeHtml,
  formatIsoDateParts,
  inferIsoDateFromDay,
  sortTripDaysByDate,
  showToast,
  openModal,
  closeModal,
  openConfirmDeleteModal,
  createInitialState,
  createNewDefaultTrip,
  syncActiveTripRef,
  switchToTrip,
  scheduleCloudSave,
  refreshTripTravelRoutes,
  renderHero,
  getCloudSyncMeta,
  importTripsFromCloudSyncId,
  exportTripsBackupJson,
  importTripsFromJsonText
} from './trip-planner.js';

import {
  isAppCurrentlyLocked
} from './trip-security.js';

import {
  attachVerifiedLocationPicker,
  syncLiveWeatherForActiveDay,
  prefetchAllDaysWeather
} from './trip-weather.js';

import {
  updateBackdropForDay,
  prefetchCardPhotoForDay,
  prefetchAllCardPhotos,
  renderForecastStrip,
  renderCarousel
} from './trip-spotlight.js';

import {
  formatMoney,
  getBudgetAnalytics,
  getSupportedCurrencyOptionsHtml,
  getMatchingBudgetItemsForCategory,
  refreshExchangeRates
} from './trip-budget-estimator.js';

import {
  openBudgetModal
} from './trip-budget-estimator-creator.js';

import {
  openReservationModal
} from './trip-booki.js';

import {
  DURATION_OPTIONS,
  TIME_SLOT_STEP,
  getTimeSlotOptions,
  formatMinutesTo12h,
  formatTimeWindow,
  roundUpToSlot,
  normalizeEventSchedule,
  rippleFlexibleActivitiesFrom,
  reorderEventInDay,
  moveEventToTimeSlot,
  moveEventAcrossDays,
  duplicateEventInDay,
  copyEventToDay,
  autoFitDaySchedule,
  searchAddressSuggestions,
  verifyAddress
} from './trip-timeline-engine.js';

import {
  renderItinerary,
  renderAll
} from './trip-planner-detail.js';

/**
 * Flash-highlight helper for activities whose time slots auto-adjusted
 */
let shiftFlashTimer = null;
function markShiftedEvents(ids = []) {
  appStore.justShiftedEventIds = new Set(ids.filter(Boolean));
  clearTimeout(shiftFlashTimer);
  shiftFlashTimer = setTimeout(() => {
    appStore.justShiftedEventIds.clear();
  }, 950);
}

function captureStartSnapshot(day) {
  const snap = new Map();
  (day?.events || []).forEach((ev) => snap.set(ev.id, ev.startMinutes));
  return snap;
}

function getChangedEventIds(day, snapshot, extraIds = []) {
  const changed = [...extraIds];
  (day?.events || []).forEach((ev) => {
    if (snapshot.has(ev.id) && snapshot.get(ev.id) !== ev.startMinutes) {
      changed.push(ev.id);
    }
  });
  return changed;
}

/**
 * Suggest the Next Calendar Date (+1 Day After the Latest Dated Day in the Trip)
 */
function suggestNextIsoDate(days = []) {
  const dated = (days || [])
    .map((d) => formatIsoDateParts(d?.isoDate || inferIsoDateFromDay(d)))
    .filter(Boolean)
    .sort((a, b) => (a.isoDate < b.isoDate ? -1 : a.isoDate > b.isoDate ? 1 : 0));

  if (dated.length === 0) return '';
  const last = dated[dated.length - 1];
  const nextDt = new Date(last.year, last.month - 1, last.day + 1);
  if (Number.isNaN(nextDt.getTime())) return '';
  const y = nextDt.getFullYear();
  const m = String(nextDt.getMonth() + 1).padStart(2, '0');
  const d = String(nextDt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Edit Current Trip Overview OR Create a Brand-New Trip (with Animated Trip Stage Picker & Day 1 Start Date)
 */
export function openHeroModal(mode = 'edit') {
  const isCreate = mode === 'create';
  const state = appStore.state;
  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all';

  const defaults = isCreate
    ? {
        title: `Trip ${appStore.trips.length + 1} · Weekend Getaway`,
        subtitle: 'A fresh travel itinerary ready for new destinations, stops, and memories.',
        stage: 'planning',
        tripLength: '3 days / 2 nights',
        firstDeparture: 'Friday · 9:00 AM',
        hotelPlan: '2 nights',
        startDate: '',
        startLocation: 'San Diego, CA',
        startLocationFullName: 'San Diego, California, United States',
        startLocationCoords: { lat: 32.7157, lng: -117.1611 }
      }
    : {
        title: state.meta.title,
        subtitle: state.meta.subtitle,
        stage: normalizeTripStage(state.stage),
        tripLength: state.meta.tripLength,
        firstDeparture: state.meta.firstDeparture,
        hotelPlan: state.meta.hotelPlan,
        startDate: state.days[0]?.isoDate || '',
        startLocation: state.days[0]?.location || ''
      };

  const stageOptionsHtml = TRIP_STAGE_ORDER.map((key) => {
    const m = TRIP_STAGE_META[key];
    return `<option value="${esc(key)}" class="bg-slate-900" ${defaults.stage === key ? 'selected' : ''}>${esc(m.label)} — ${esc(m.desc)}</option>`;
  }).join('');

  let heroLocationPicker = null;
  let isSavingHero = false;

  openModal({
    title: isCreate ? 'Edit Trip Overview · New Trip' : 'Edit Trip Overview',
    bodyHtml: `
      <div class="space-y-4">
        ${isCreate ? `
          <div class="relative overflow-hidden rounded-2xl bg-gradient-to-r from-orange-500/20 via-sky-500/15 to-indigo-500/20 border border-white/20 p-4 flex items-center gap-3.5 animate-fadeUp">
            <div class="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent animate-shimmer"></div>
            <div class="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-orange-400/30 to-sky-400/30 border border-white/25 flex items-center justify-center text-white shrink-0 animate-floatGentle">
              ${ICONS.newTrip}
            </div>
            <div class="relative z-10 min-w-0">
              <div class="text-[10px] font-bold uppercase tracking-widest text-sky-300">New Default Trip</div>
              <p class="text-xs text-white/80 leading-relaxed mt-0.5">Fill out your trip overview below — your previous trips stay safely saved in the <strong>Trips</strong> menu.</p>
            </div>
          </div>
        ` : ''}

        <div class="space-y-3 animate-fadeUp" style="animation-delay: 60ms;">
          <div>
            <label class="block text-xs font-semibold text-white/60 mb-1">Trip Title</label>
            <input id="hTitle" placeholder="e.g. Summer Coast Road Trip" class="${inp}" value="${esc(defaults.title)}" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-white/60 mb-1">Subtitle / Description</label>
            <textarea id="hSub" rows="2" placeholder="Describe the highlights of your trip..." class="${inp}">${esc(defaults.subtitle)}</textarea>
          </div>

          <!-- Animated Trip Stage Selector -->
          <div>
            <div class="flex items-center justify-between gap-2 mb-1">
              <label for="hStage" class="block text-xs font-semibold text-white/60">Trip Stage</label>
              <span id="hStagePreview">${renderTripStageBadgeHtml(defaults.stage, { size: 'sm' })}</span>
            </div>
            <select id="hStage" class="${inp}">${stageOptionsHtml}</select>
          </div>

          ${isCreate ? `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div class="sm:col-span-2 space-y-1.5">
                <label class="block text-xs font-semibold text-sky-300/90">Starting Destination <span class="text-white/40 font-normal">(Verify for Weather)</span></label>
                <div class="flex items-center gap-1.5">
                  <input
                    id="hLoc"
                    autocomplete="off"
                    placeholder="e.g. San Diego, CA · Tokyo, Japan"
                    class="${inp} border-sky-400/30 flex-1 min-w-0"
                    value="${esc(defaults.startLocation)}"
                  />
                  <button
                    id="hVerifyLocBtn"
                    type="button"
                    class="px-3 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-xs font-semibold text-sky-100 transition-all cursor-pointer shrink-0"
                  >Verify</button>
                </div>
                <div id="hLocSuggestions" class="hidden rounded-2xl border border-sky-400/30 bg-[#141720]/98 backdrop-blur-2xl p-1.5 space-y-1 shadow-2xl shadow-black/70 max-h-52 overflow-y-auto animate-slideDown"></div>
                <div id="hLocVerifyStatus" class="text-[11px] leading-snug text-white/50"></div>
              </div>
              <div>
                <label for="hStartDate" class="block text-xs font-semibold text-orange-300/90 mb-1">Day 1 Date <span class="text-white/40 font-normal">(Opt.)</span></label>
                <input id="hStartDate" type="date" class="booki-picker-input ${inp} border-orange-400/30 tabular-nums" value="${esc(defaults.startDate)}" />
              </div>
            </div>
          ` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div><label class="block text-xs font-semibold text-white/60 mb-1">Trip Length</label><input id="hLen" class="${inp}" value="${esc(defaults.tripLength)}" /></div>
            <div><label class="block text-xs font-semibold text-white/60 mb-1">First Departure</label><input id="hDep" class="${inp}" value="${esc(defaults.firstDeparture)}" /></div>
            <div><label class="block text-xs font-semibold text-white/60 mb-1">Hotel Plan</label><input id="hHotel" class="${inp}" value="${esc(defaults.hotelPlan)}" /></div>
          </div>
        </div>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: isCreate ? 'Create New Trip' : 'Save Changes',
        variant: 'primary',
        onClick: async () => {
          if (isSavingHero) return;
          const title = document.getElementById('hTitle').value.trim();
          if (!title) return showToast('Please enter a trip title', 'error');
          const subtitle = document.getElementById('hSub').value.trim();
          const stage = normalizeTripStage(document.getElementById('hStage')?.value || defaults.stage);
          const tripLength = document.getElementById('hLen').value.trim() || defaults.tripLength;
          const firstDeparture = document.getElementById('hDep').value.trim() || defaults.firstDeparture;
          const hotelPlan = document.getElementById('hHotel').value.trim() || defaults.hotelPlan;

          if (isCreate) {
            isSavingHero = true;
            const locRes = await heroLocationPicker.ensureVerified();
            isSavingHero = false;

            if (!locRes.ok) {
              if (locRes.reason === 'ambiguous') {
                return showToast('Multiple locations match — please pick the exact one from the list', 'error');
              }
              return showToast('Please verify the starting destination first', 'error');
            }

            const startDate = document.getElementById('hStartDate')?.value.trim() || '';

            const newTrip = createNewDefaultTrip({
              title,
              subtitle,
              stage,
              tripLength,
              firstDeparture,
              hotelPlan,
              startDate,
              startLocation: locRes.label,
              startLocationFullName: locRes.fullName,
              startLocationCoords: locRes.coords
            });
            appStore.trips.push(newTrip);
            closeModal();
            switchToTrip(newTrip.id, true);
            showToast(`Created "${title}" (${locRes.label})!`);
          } else {
            appStore.state.meta.title = title;
            appStore.state.meta.subtitle = subtitle;
            appStore.state.stage = stage;
            appStore.state.meta.tripLength = tripLength;
            appStore.state.meta.firstDeparture = firstDeparture;
            appStore.state.meta.hotelPlan = hotelPlan;
            closeModal();
            renderHero();
            renderForecastStrip();
            scheduleCloudSave();
            showToast('Trip overview updated');
          }
        }
      }
    ]
  });

  const stageSel = document.getElementById('hStage');
  const stagePreview = document.getElementById('hStagePreview');
  stageSel?.addEventListener('change', () => {
    if (stagePreview) {
      stagePreview.innerHTML = renderTripStageBadgeHtml(stageSel.value, { size: 'sm' });
    }
  });

  if (isCreate) {
    heroLocationPicker = attachVerifiedLocationPicker({
      inputId: 'hLoc',
      verifyBtnId: 'hVerifyLocBtn',
      suggestionsId: 'hLocSuggestions',
      statusId: 'hLocVerifyStatus',
      initialLocation: defaults.startLocation,
      initialFullName: defaults.startLocationFullName,
      initialCoords: defaults.startLocationCoords
    });
  }

  setTimeout(() => {
    const titleEl = document.getElementById('hTitle');
    if (titleEl && isCreate) {
      titleEl.focus();
      titleEl.select();
    }
  }, 120);
}

/**
 * ============================================================================
 * IMPORT & BACKUP TRIPS MODAL
 * (1-Click Copy from Legacy NestVaca Sync ID + .json Export / Restore)
 * ============================================================================
 */
export function openImportBackupTripsModal() {
  const syncMeta = getCloudSyncMeta();
  const inp = 'w-full rounded-xl border border-white/15 bg-black/45 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/45 transition-all';
  const defaultSourceId = syncMeta.isHouseholdScoped ? syncMeta.legacyDefaultId : '';
  let importMode = 'merge';

  openModal({
    title: 'Import & Backup Trips',
    bodyHtml: `
      <div class="space-y-4">
        <!-- Active Family Workspace Sync Banner -->
        <div class="rounded-2xl bg-gradient-to-r from-sky-500/15 via-indigo-500/12 to-orange-500/15 border border-white/18 p-3.5 flex items-start gap-3">
          <span class="w-9 h-9 rounded-xl bg-black/40 border border-white/18 flex items-center justify-center text-sky-300 shrink-0 mt-0.5">
            ${ICONS.shieldCheck}
          </span>
          <div class="min-w-0 space-y-0.5">
            <div class="text-xs font-bold text-white flex flex-wrap items-center gap-1.5">
              <span>${syncMeta.isHouseholdScoped ? 'Private NestKnot Family Vault Active' : 'Standalone NestVaca Cloud Active'}</span>
              <span class="px-2 py-0.5 rounded-full text-[9.5px] font-mono bg-black/45 border border-white/15 text-sky-200">${esc(syncMeta.syncId)}</span>
            </div>
            <p class="text-[11px] text-white/65 leading-relaxed">
              ${syncMeta.isHouseholdScoped
                ? 'Each NestKnot family has its own separate trips. Copy your existing saved trips below — your original NestVaca data stays untouched as a safe backup.'
                : 'Back up your trips to a .json file or import trips from another NestVaca Sync ID.'}
            </p>
          </div>
        </div>

        <!-- Import Mode Selector (Merge vs Replace) -->
        <div class="space-y-1.5">
          <label class="block text-[11px] font-bold uppercase tracking-wider text-white/55">When Importing</label>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" data-import-mode="merge" class="py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all">
              Merge &amp; Keep Current
            </button>
            <button type="button" data-import-mode="replace" class="py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all">
              Replace Current Trips
            </button>
          </div>
          <p class="text-[10.5px] text-white/45">Tip: If this family only has the untouched default sample trip, importing automatically replaces it cleanly.</p>
        </div>

        <!-- Section 1: 1-Click Cloud Import from Legacy NestVaca -->
        <div class="rounded-2xl border border-orange-400/30 bg-orange-500/[0.07] p-3.5 space-y-2.5">
          <div class="flex items-center gap-2 text-xs font-bold text-orange-200">
            <span>${ICONS.trips}</span>
            <span>Import from Existing NestVaca Cloud</span>
          </div>
          <p class="text-[11px] text-white/65 leading-relaxed">
            Enter your old NestVaca Sync ID (default is <code class="px-1.5 py-0.5 rounded bg-black/45 text-orange-200">my-trip-planner</code>) to copy all saved trips into this family account.
          </p>
          <div class="flex flex-col sm:flex-row gap-2">
            <input
              id="legacySyncIdInput"
              type="text"
              autocomplete="off"
              placeholder="e.g. my-trip-planner"
              value="${esc(defaultSourceId)}"
              class="${inp} font-mono text-xs flex-1"
            />
            <button
              id="runCloudImportBtn"
              type="button"
              class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-sky-500 hover:from-orange-400 hover:to-sky-400 text-xs font-bold text-white shadow-lg transition-all cursor-pointer shrink-0"
            >Import Trips</button>
          </div>
          <div id="cloudImportStatus" class="hidden text-xs font-semibold"></div>
        </div>

        <!-- Section 2: Download / Restore Local JSON Backup -->
        <div class="rounded-2xl border border-white/14 bg-white/[0.04] p-3.5 space-y-2.5">
          <div class="flex items-center gap-2 text-xs font-bold text-sky-200">
            <span>${ICONS.download}</span>
            <span>JSON File Backup &amp; Restore</span>
          </div>
          <p class="text-[11px] text-white/60 leading-relaxed">
            Save an offline <code>.json</code> copy of all trips in this workspace, or upload a previous backup file.
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              id="exportTripsJsonBtn"
              type="button"
              class="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-sky-500/25 border border-white/15 hover:border-sky-400/45 text-xs font-bold text-white transition-all cursor-pointer"
            >
              <span>${ICONS.download}</span>
              <span>Download .json Backup</span>
            </button>
            <button
              id="triggerJsonUploadBtn"
              type="button"
              class="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-emerald-500/25 border border-white/15 hover:border-emerald-400/45 text-xs font-bold text-white transition-all cursor-pointer"
            >
              <span>${ICONS.upload}</span>
              <span>Restore from .json File</span>
            </button>
            <input id="importJsonFileInput" type="file" accept=".json,application/json" class="hidden" />
          </div>
          <div id="jsonImportStatus" class="hidden text-xs font-semibold"></div>
        </div>
      </div>
    `,
    footerButtons: [
      { label: '← Back to My Trips', onClick: () => openTripsModal() },
      { label: 'Close', onClick: closeModal }
    ]
  });

  const syncModeButtons = () => {
    document.querySelectorAll('[data-import-mode]').forEach((btn) => {
      const active = btn.dataset.importMode === importMode;
      btn.className = active
        ? 'py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all bg-sky-500/24 border-sky-400/55 text-white ring-1 ring-white/30'
        : 'py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-all bg-black/35 border-white/12 text-white/60 hover:text-white hover:bg-white/10';
    });
  };

  document.querySelectorAll('[data-import-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      importMode = btn.dataset.importMode || 'merge';
      syncModeButtons();
    });
  });
  syncModeButtons();

  // 1. Cloud Import Handler
  const cloudBtn = document.getElementById('runCloudImportBtn');
  const cloudInp = document.getElementById('legacySyncIdInput');
  const cloudStatus = document.getElementById('cloudImportStatus');

  cloudBtn?.addEventListener('click', async () => {
    const sourceId = cloudInp?.value.trim() || '';
    if (!sourceId) {
      if (cloudStatus) {
        cloudStatus.className = 'text-xs font-semibold text-rose-300';
        cloudStatus.textContent = 'Please enter a Sync ID (e.g. my-trip-planner).';
      }
      cloudInp?.focus();
      return;
    }

    cloudBtn.disabled = true;
    cloudBtn.textContent = 'Importing...';
    if (cloudStatus) {
      cloudStatus.className = 'text-xs font-semibold text-sky-200';
      cloudStatus.textContent = `Fetching saved trips from "${sourceId}"...`;
    }

    const res = await importTripsFromCloudSyncId(sourceId, { mode: importMode });

    cloudBtn.disabled = false;
    cloudBtn.textContent = 'Import Trips';

    if (res.ok) {
      showToast(`Imported ${res.count} saved trip${res.count === 1 ? '' : 's'} into your family NestVaca!`);
      openTripsModal();
    } else if (cloudStatus) {
      cloudStatus.className = 'text-xs font-semibold text-rose-300';
      cloudStatus.textContent = res.error || 'Could not import trips.';
    }
  });

  // 2. JSON Export Handler
  document.getElementById('exportTripsJsonBtn')?.addEventListener('click', () => {
    const ok = exportTripsBackupJson();
    if (ok) showToast('Downloaded NestVaca .json backup!');
    else showToast('Unable to export backup file', 'error');
  });

  // 3. JSON Restore Handler
  const fileInput = document.getElementById('importJsonFileInput');
  const jsonStatus = document.getElementById('jsonImportStatus');

  document.getElementById('triggerJsonUploadBtn')?.addEventListener('click', () => {
    fileInput?.click();
  });

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (jsonStatus) {
      jsonStatus.className = 'text-xs font-semibold text-sky-200';
      jsonStatus.textContent = `Reading "${file.name}"...`;
    }
    try {
      const text = await file.text();
      const res = await importTripsFromJsonText(text, { mode: importMode });
      if (res.ok) {
        showToast(`Restored ${res.count} trip${res.count === 1 ? '' : 's'} from backup!`);
        openTripsModal();
      } else if (jsonStatus) {
        jsonStatus.className = 'text-xs font-semibold text-rose-300';
        jsonStatus.textContent = res.error || 'Could not restore backup.';
      }
    } catch (err) {
      if (jsonStatus) {
        jsonStatus.className = 'text-xs font-semibold text-rose-300';
        jsonStatus.textContent = 'Unable to read that file.';
      }
    } finally {
      fileInput.value = '';
    }
  });
}

/**
 * Previous & Saved Trips Switcher Modal
 * - Animated 8-Stage Dropdown right next to each Trip Title
 * - Includes Import / Backup access for transferring legacy NestVaca trips per NestKnot household
 */
export function openTripsModal() {
  const locked = isAppCurrentlyLocked();
  const syncMeta = getCloudSyncMeta();

  const tripCardsHtml = appStore.trips.map((trip, idx) => {
    const isCurrent = trip.id === appStore.activeTripId;
    const stageKey = normalizeTripStage(trip.stage);
    const stats = getBudgetAnalytics(trip);
    const estFmt = formatMoney(stats.estTotalHome, stats.homeCur, { compact: true });
    const finFmt = formatMoney(stats.finTotalHome, stats.homeCur, { compact: true });
    const hasAnyFinal = stats.itemsWithFinalCount > 0;
    const dayCount = trip.days?.length || 0;
    const firstLoc = trip.days?.[0]?.location || 'Custom Trip';
    const isCancelled = stageKey === 'cancelled';

    const menuOptionsHtml = TRIP_STAGE_ORDER.map((optKey) => {
      const meta = TRIP_STAGE_META[optKey];
      const selected = optKey === stageKey;
      return `
        <button
          type="button"
          data-stage-pick-trip="${esc(trip.id)}"
          data-stage-pick-val="${esc(optKey)}"
          class="trip-stage-option ${selected ? 'is-selected' : ''}"
        >
          <span class="flex items-center gap-2 min-w-0">
            ${renderTripStageBadgeHtml(optKey, { size: 'sm' })}
          </span>
          <span class="text-[10px] text-white/55 truncate ml-1">${selected ? '✓' : esc(meta.desc.split(' ')[0])}</span>
        </button>
      `;
    }).join('');

    return `
      <div
        data-trip-select="${esc(trip.id)}"
        class="group relative rounded-2xl border p-4 transition-all duration-200 cursor-pointer animate-fadeUp ${
          isCurrent
            ? 'bg-gradient-to-r from-orange-500/15 to-sky-500/15 border-sky-400/50 shadow-lg shadow-sky-500/10'
            : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 hover:border-white/25'
        } ${isCancelled ? 'opacity-80' : ''}"
        style="animation-delay: ${idx * 45}ms;"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h4 class="text-sm sm:text-base font-semibold text-white truncate max-w-full ${isCancelled ? 'line-through text-white/65' : ''}">${esc(trip.meta?.title || 'Untitled Trip')}</h4>

              <!-- Interactive Animated Trip Stage Dropdown -->
              <div class="trip-stage-dropdown" data-stage-dropdown="${esc(trip.id)}">
                <button
                  type="button"
                  data-stage-trigger="${esc(trip.id)}"
                  aria-haspopup="listbox"
                  aria-expanded="false"
                  title="${locked ? 'Unlock NestVaca to change trip stage' : 'Change trip stage'}"
                  class="inline-flex items-center focus:outline-none"
                >
                  ${renderTripStageBadgeHtml(stageKey, {
                    size: 'sm',
                    showChevron: true,
                    extraClass: 'trip-stage-trigger'
                  })}
                </button>
                <div
                  data-stage-menu="${esc(trip.id)}"
                  role="listbox"
                  class="trip-stage-menu hidden space-y-0.5 animate-slideDown"
                >
                  <div class="px-2 py-1 text-[9px] font-bold uppercase tracking-widest text-white/45">Select Trip Stage</div>
                  ${menuOptionsHtml}
                </div>
              </div>

              ${isCurrent ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-white/12 border border-white/20 text-sky-200">Viewing</span>` : ''}
            </div>
            <p class="text-xs text-white/60 line-clamp-1">${esc(trip.meta?.subtitle || '')}</p>
            <div class="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-white/75">
              <span class="px-2 py-0.5 rounded-lg bg-black/30 border border-white/10">${esc(firstLoc)}</span>
              <span class="px-2 py-0.5 rounded-lg bg-black/30 border border-white/10">${dayCount} ${dayCount === 1 ? 'Day' : 'Days'}</span>
              <span class="px-2 py-0.5 rounded-lg bg-black/30 border border-white/10 text-orange-200 tabular-nums">${esc(estFmt)} est.</span>
              <span class="px-2 py-0.5 rounded-lg ${hasAnyFinal ? 'bg-sky-500/15 border border-sky-400/35 text-sky-200 font-semibold' : 'bg-black/30 border border-white/10 text-white/55'} tabular-nums">${esc(finFmt)} final</span>
              ${stats.tripCur ? `<span class="px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-[10px] font-bold">${esc(stats.homeCur)}→${esc(stats.tripCur)}</span>` : ''}
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            ${!isCurrent ? `<span class="px-2.5 py-1 rounded-xl text-xs font-semibold bg-white/10 group-hover:bg-sky-500/30 text-white transition-colors">Open</span>` : ''}
            ${appStore.trips.length > 1 && !locked ? `
              <button type="button" data-trip-delete="${esc(trip.id)}" title="Delete Trip" class="p-1.5 rounded-xl text-white/45 hover:text-rose-300 hover:bg-rose-500/20 transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer">
                ${ICONS.trash}
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');

  openModal({
    title: `My Trips (${appStore.trips.length})`,
    bodyHtml: `
      <div id="myTripsModalRoot" class="space-y-3">
        ${syncMeta.isHouseholdScoped ? `
          <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-400/25 text-[11px] text-sky-100">
            <span class="inline-flex items-center gap-1.5">
              <span class="text-sky-300">${ICONS.shieldCheck}</span>
              <span>Private to your NestKnot household</span>
            </span>
            <button type="button" id="tripsQuickImportLink" class="font-bold text-orange-200 hover:text-white underline cursor-pointer">
              Have old saved trips? Import →
            </button>
          </div>
        ` : ''}
        <p class="text-xs text-white/60">
          ${locked
            ? 'Select any trip below to view its Dashboard. Unlock NestVaca with your PIN or Password to change stages or create, edit, and delete trips.'
            : 'Click any trip to open it, or click the animated stage badge next to a trip title to update its stage.'}
        </p>
        <div id="myTripsCardsList" class="space-y-2.5 transition-all">${tripCardsHtml}</div>
      </div>
    `,
    footerButtons: [
      {
        label: 'Import / Backup',
        onClick: () => {
          plannerHooks.requireUnlock(
            () => openImportBackupTripsModal(),
            {
              title: 'Unlock Import & Backup',
              reason: 'Enter your PIN or Password to import or back up trips.'
            }
          );
        }
      },
      {
        label: locked ? 'Unlock · + New Trip' : '+ New Trip',
        variant: 'primary',
        onClick: () => {
          closeModal();
          plannerHooks.requireUnlock(
            () => openHeroModal('create'),
            {
              title: 'Unlock to Create Trip',
              reason: 'Enter your PIN or Password to create a new trip.'
            }
          );
        }
      },
      { label: 'Close', onClick: closeModal }
    ]
  });

  document.getElementById('tripsQuickImportLink')?.addEventListener('click', () => {
    plannerHooks.requireUnlock(
      () => openImportBackupTripsModal(),
      {
        title: 'Unlock Import & Backup',
        reason: 'Enter your PIN or Password to import saved trips.'
      }
    );
  });

  const modalRoot = document.getElementById('myTripsModalRoot');
  const cardsList = document.getElementById('myTripsCardsList');

  const closeAllStageMenus = () => {
    document.querySelectorAll('[data-stage-menu]').forEach((m) => m.classList.add('hidden'));
    document.querySelectorAll('[data-stage-trigger]').forEach((t) => t.setAttribute('aria-expanded', 'false'));
    document.querySelectorAll('[data-trip-select]').forEach((c) => c.classList.remove('z-30'));
    cardsList?.classList.remove('pb-48');
  };

  // Interactive Stage Dropdown Trigger
  document.querySelectorAll('[data-stage-trigger]').forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const tripId = trigger.dataset.stageTrigger;

      if (isAppCurrentlyLocked()) {
        plannerHooks.requireUnlock(() => openTripsModal(), {
          title: 'Unlock to Change Stage',
          reason: 'Enter your PIN or Password to change trip stages.'
        });
        return;
      }

      const menu = document.querySelector(`[data-stage-menu="${tripId}"]`);
      const card = trigger.closest('[data-trip-select]');
      if (!menu) return;

      const wasOpen = !menu.classList.contains('hidden');
      closeAllStageMenus();

      if (!wasOpen) {
        menu.classList.remove('hidden');
        trigger.setAttribute('aria-expanded', 'true');
        card?.classList.add('z-30');
        cardsList?.classList.add('pb-48');
        requestAnimationFrame(() => {
          menu.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      }
    });
  });

  // Select a New Trip Stage from Dropdown
  document.querySelectorAll('[data-stage-pick-val]').forEach((optBtn) => {
    optBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tripId = optBtn.dataset.stagePickTrip;
      const nextStage = normalizeTripStage(optBtn.dataset.stagePickVal);
      const targetTrip = appStore.trips.find((t) => t.id === tripId);
      if (!targetTrip) return;

      targetTrip.stage = nextStage;
      const stageMeta = getTripStageMeta(nextStage);

      if (targetTrip.id === appStore.activeTripId) {
        renderHero();
      }
      scheduleCloudSave();
      showToast(`"${targetTrip.meta?.title || 'Trip'}" set to ${stageMeta.label}`);
      openTripsModal();
    });
  });

  // Clicking Anywhere Else Inside Modal Closes Any Open Stage Dropdown
  modalRoot?.addEventListener('click', (e) => {
    if (!e.target.closest('[data-stage-dropdown]')) {
      closeAllStageMenus();
    }
  });

  // Trip Card Selection (Ignores Stage Dropdown & Delete Button Clicks)
  document.querySelectorAll('[data-trip-select]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-trip-delete]') || e.target.closest('[data-stage-dropdown]')) return;
      const id = card.dataset.tripSelect;
      closeModal();
      if (id !== appStore.activeTripId) {
        switchToTrip(id);
      }
    });
  });

  document.querySelectorAll('[data-trip-delete]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetId = btn.dataset.tripDelete;
      const targetTrip = appStore.trips.find((t) => t.id === targetId);
      if (!targetTrip || appStore.trips.length <= 1) return;

      plannerHooks.requireUnlock(() => {
        openConfirmDeleteModal({
          title: 'Delete Saved Trip',
          itemName: targetTrip.meta?.title || 'Trip',
          detail: 'This will permanently remove this trip and all of its days, Booki bookings, budget, and notes.',
          confirmLabel: 'Yes, Delete Trip',
          onConfirm: () => {
            appStore.trips = appStore.trips.filter((t) => t.id !== targetId);
            if (appStore.activeTripId === targetId) {
              switchToTrip(appStore.trips[0].id, true);
            } else {
              renderHero();
              scheduleCloudSave();
            }
            showToast('Trip deleted');
            openTripsModal();
          }
        });
      }, {
        title: 'Unlock to Delete Trip',
        reason: 'Enter your PIN or Password to delete a saved trip.'
      });
    });
  });
}

/**
 * Add or Edit Trip Day Modal
 * - Compact Day Code + Choose Calendar Date row (replaces redundant Date Label)
 * - Saving automatically sorts Days & Destination Spotlight chronologically by Date
 */
export function openDayModal(dayId = null) {
  const state = appStore.state;
  const existing = dayId ? state.days.find((d) => d.id === dayId) : null;
  const existingIdx = existing ? state.days.findIndex((d) => d.id === existing.id) : state.days.length;
  const displayDayNum = existingIdx + 1;

  const initIsoDate = existing
    ? (existing.isoDate || inferIsoDateFromDay(existing) || '')
    : suggestNextIsoDate(state.days);
  const initDateParts = formatIsoDateParts(initIsoDate);

  const initShortDay = existing
    ? (existing.shortDay || (initDateParts ? initDateParts.shortDay : `DAY ${displayDayNum}`))
    : (initDateParts ? initDateParts.shortDay : `DAY ${displayDayNum}`);
  const initTitle = existing
    ? existing.title
    : (initDateParts ? `Day ${displayDayNum} · ${initDateParts.fullDateLabel}` : `Day ${displayDayNum} · `);

  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all';
  const currentScene = existing?.scene || 'desert';
  const sceneOptions = [
    { k: 'ps_tramway', l: 'Palm Springs Aerial Tramway' },
    { k: 'xmas_lights', l: 'Christmas Lights & Golden Glow' },
    { k: 'xmas_village', l: 'Christmas Village & Festive Street' },
    { k: 'lights', l: 'Twilight Foothills & Holiday Lights' },
    { k: 'desert', l: 'Desert Oasis & Palm Sunset' },
    { k: 'tram', l: 'Alpine Mountain Peaks & Snow' },
    { k: 'farm', l: 'Evergreen Pine Forest & Village' },
    { k: 'beach', l: 'Coastal Ocean Sunset' },
    { k: 'canyon', l: 'Red Rock Canyon & Mesa' },
    { k: 'city', l: 'Neon City Skyline & Night' },
    { k: 'lake', l: 'Emerald Lake & Reflections' },
    { k: 'meadow', l: 'Golden Valley & Wildflowers' },
    { k: 'autumn', l: 'Autumn Forest & Foliage' },
    { k: 'custom', l: 'Custom Photo Links (Paste URL)' }
  ].map((o) => `<option value="${o.k}" class="bg-slate-900" ${currentScene === o.k ? 'selected' : ''}>${o.l}</option>`).join('');

  let dayLocationPicker = null;
  let isSavingDay = false;
  let dateExplicitlyCleared = false;

  openModal({
    title: existing ? 'Edit Day Details' : 'Add New Day',
    bodyHtml: `
      <div class="space-y-3">
        <!-- Day Code + Choose Calendar Date (Replaces Date Label & Auto-Sorts by Date) -->
        <div class="space-y-1.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label for="dShort" class="block text-xs font-semibold text-white/60 mb-1">Day Code</label>
              <input id="dShort" placeholder="FRI" class="${inp}" value="${esc(initShortDay)}" />
            </div>
            <div>
              <div class="flex items-center justify-between gap-2 mb-1">
                <label for="dIsoDate" class="inline-flex items-center gap-1 text-xs font-semibold text-orange-300/95">
                  <span class="text-orange-300">${ICONS.calendarClock}</span>
                  <span>Choose Calendar Date</span>
                </label>
                <button id="dClearDateBtn" type="button" class="text-[10px] font-semibold text-white/45 hover:text-white cursor-pointer">Clear</button>
              </div>
              <input
                id="dIsoDate"
                type="date"
                class="booki-picker-input ${inp} border-orange-400/35 tabular-nums"
                value="${esc(initIsoDate)}"
              />
            </div>
          </div>
          <div id="dCalendarPreview" class="text-[11px] leading-snug ${initDateParts ? 'text-sky-200/90 font-medium' : 'text-white/45'}">
            ${initDateParts
              ? `${esc(initDateParts.fullDateLabel)}, ${initDateParts.year} · Auto-sorted by date`
              : 'Pick a calendar date to auto-fill Day Code & arrange days chronologically.'}
          </div>
        </div>

        <!-- Verified Location (Live Temp) Picker -->
        <div class="relative space-y-1.5">
          <label class="block text-xs font-semibold text-sky-300/90">Location (Live Temp) <span class="text-white/40 font-normal">(Pick match or Verify exact city)</span></label>
          <div class="flex items-center gap-1.5">
            <input
              id="dLoc"
              autocomplete="off"
              placeholder="Search city &amp; state/country (e.g. Palm Springs, CA · Tokyo, Japan)"
              class="${inp} border-sky-400/30 flex-1 min-w-0"
              value="${esc(existing ? existing.location : '')}"
            />
            <button
              id="dVerifyLocBtn"
              type="button"
              class="px-3 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-xs font-semibold text-sky-100 transition-all cursor-pointer shrink-0"
            >Verify</button>
          </div>
          <div id="dLocSuggestions" class="hidden rounded-2xl border border-sky-400/30 bg-[#141720]/98 backdrop-blur-2xl p-1.5 space-y-1 shadow-2xl shadow-black/70 max-h-52 overflow-y-auto animate-slideDown"></div>
          <div id="dLocVerifyStatus" class="text-[11px] leading-snug text-white/50">
            Type a city or destination, then pick a match or click Verify so weather never confuses locations.
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-white/60 mb-1">Landscape &amp; 3D Scene</label>
          <select id="dScene" class="${inp}">${sceneOptions}</select>
        </div>

        <div id="customPhotoBox" class="${currentScene === 'custom' ? '' : 'hidden'} rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3.5 space-y-3 animate-popIn">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-sky-200">Custom Photo Links</span>
            <span class="text-[11px] text-white/55">Paste any direct image URL (.jpg, .png, .webp)</span>
          </div>
          <div class="space-y-2.5">
            <div>
              <label class="block text-[11px] font-semibold text-white/70 mb-1">3D Spotlight Card Image URL</label>
              <div class="flex items-center gap-2">
                <input id="dCustomCardUrl" type="url" placeholder="https://example.com/card-photo.jpg" class="${inp} text-xs" value="${esc(existing?.customCardUrl || '')}" />
                <img id="previewCustomCard" src="${esc(existing?.customCardUrl || 'https://placehold.co/96x64/16171d/94a3b8?text=Card')}" alt="Card preview" onerror="this.src='https://placehold.co/96x64/16171d/f87171?text=Invalid'" class="w-14 h-10 rounded-lg object-cover border border-white/15 shrink-0 bg-black/40" />
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-semibold text-white/70 mb-1">Main Page Background Image URL (Optional)</label>
              <div class="flex items-center gap-2">
                <input id="dCustomBgUrl" type="url" placeholder="https://example.com/background-landscape.jpg" class="${inp} text-xs" value="${esc(existing?.customBgUrl || '')}" />
                <img id="previewCustomBg" src="${esc(existing?.customBgUrl || 'https://placehold.co/96x64/16171d/94a3b8?text=BG')}" alt="Background preview" onerror="this.src='https://placehold.co/96x64/16171d/f87171?text=Invalid'" class="w-14 h-10 rounded-lg object-cover border border-white/15 shrink-0 bg-black/40" />
              </div>
            </div>
          </div>
        </div>

        <div><label class="block text-xs font-semibold text-white/60 mb-1">Full Day Title</label><input id="dTitle" placeholder="Day 5 · Tuesday, Dec 1" class="${inp}" value="${esc(initTitle)}" /></div>
        <div><label class="block text-xs font-semibold text-white/60 mb-1">Subtitle / Theme</label><input id="dSub" placeholder="Highlights for the day" class="${inp}" value="${esc(existing ? existing.subtitle : '')}" /></div>
        <div><label class="block text-xs font-semibold text-white/60 mb-1">Hotel / Status Tag</label><input id="dTag" placeholder="Hotel: Palm Desert" class="${inp}" value="${esc(existing ? existing.tag : '')}" /></div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div><label class="block text-xs font-semibold text-white/60 mb-1">Tip Label</label><input id="dNoteTitle" class="${inp}" value="${esc(existing ? existing.noteTitle : 'Reminder')}" /></div>
          <div class="sm:col-span-2"><label class="block text-xs font-semibold text-white/60 mb-1">Day Tip / Note</label><textarea id="dNoteBody" rows="2" class="${inp}">${esc(existing ? existing.noteBody : '')}</textarea></div>
        </div>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: existing ? 'Save Day' : 'Create Day',
        variant: 'primary',
        onClick: async () => {
          if (isSavingDay) return;
          const title = document.getElementById('dTitle').value.trim();
          if (!title) return showToast('Please enter a day title', 'error');
          const selectedScene = document.getElementById('dScene').value;
          const customCardUrl = document.getElementById('dCustomCardUrl')?.value.trim() || '';
          const customBgUrl = document.getElementById('dCustomBgUrl')?.value.trim() || '';

          if (selectedScene === 'custom' && !customCardUrl && !customBgUrl) {
            return showToast('Please paste at least one custom photo link', 'error');
          }

          isSavingDay = true;
          const locRes = await dayLocationPicker.ensureVerified();
          isSavingDay = false;

          if (!locRes.ok) {
            if (locRes.reason === 'ambiguous') {
              return showToast('Multiple locations match — please pick the exact one from the list', 'error');
            }
            return showToast('Please verify the location before saving', 'error');
          }

          const rawIsoDate = document.getElementById('dIsoDate')?.value.trim() || '';
          const parsedIso = formatIsoDateParts(rawIsoDate);
          const shortDayVal = document.getElementById('dShort').value.trim() || (parsedIso ? parsedIso.shortDay : `DAY ${displayDayNum}`);
          const shortDateVal = parsedIso
            ? parsedIso.shortDate
            : (existing && !initIsoDate && !dateExplicitlyCleared ? (existing.shortDate || '') : '');

          const prevCoords = normalizeLocationCoords(existing?.locationCoords);
          const locationChanged = !existing ||
            !prevCoords ||
            Math.abs(prevCoords.lat - locRes.coords.lat) > 0.001 ||
            Math.abs(prevCoords.lng - locRes.coords.lng) > 0.001;

          const payload = {
            isoDate: parsedIso ? parsedIso.isoDate : '',
            shortDay: shortDayVal,
            shortDate: shortDateVal,
            location: locRes.label,
            locationFullName: locRes.fullName,
            locationCoords: { lat: locRes.coords.lat, lng: locRes.coords.lng },
            locationVerified: true,
            landmark: existing && !locationChanged ? (existing.landmark || locRes.fullName) : locRes.fullName,
            cardLandmark: existing && !locationChanged ? (existing.cardLandmark || `${locRes.fullName} sightseeing`) : `${locRes.fullName} sightseeing`,
            resolvedCardPhoto: null,
            scene: selectedScene,
            useScenePreset: selectedScene !== 'custom',
            customCardUrl,
            customBgUrl,
            title,
            subtitle: document.getElementById('dSub').value.trim(),
            tag: document.getElementById('dTag').value.trim(),
            noteTitle: document.getElementById('dNoteTitle').value.trim() || 'Tip',
            noteBody: document.getElementById('dNoteBody').value.trim()
          };

          let savedDayId = existing?.id;
          const prevOrder = state.days.map((d) => d.id).join('|');

          if (existing) {
            if (locationChanged) payload.temp = '--°F';
            Object.assign(existing, payload);
          } else {
            savedDayId = uid('day');
            state.days.push({ id: savedDayId, temp: '--°F', ...payload, events: [] });
          }

          sortTripDaysByDate(state, { focusDayId: savedDayId, renumberTitles: true });
          const orderChanged = prevOrder !== state.days.map((d) => d.id).join('|');

          closeModal();

          const activeDay = state.days[appStore.activeCarouselIndex];
          updateBackdropForDay(activeDay);
          if (activeDay) {
            prefetchCardPhotoForDay(activeDay).then(() => {
              renderCarousel();
              plannerHooks.renderDashboard();
            });
          }
          renderForecastStrip();
          renderCarousel();
          renderItinerary();
          plannerHooks.syncBudgetFromSources({ silent: true });
          plannerHooks.renderBudget();
          plannerHooks.renderDashboard();
          syncLiveWeatherForActiveDay();
          refreshTripTravelRoutes();
          scheduleCloudSave();

          if (existing) {
            showToast(
              orderChanged
                ? `Day updated & arranged by date (${locRes.label})`
                : `Day updated (${locRes.label}) · syncing live weather...`
            );
          } else {
            showToast(
              parsedIso
                ? `Added ${parsedIso.shortDate} (${locRes.label}) & sorted by date`
                : `New day added (${locRes.label}) · syncing live weather...`
            );
          }
        }
      }
    ]
  });

  const isoDateInp = document.getElementById('dIsoDate');
  const clearDateBtn = document.getElementById('dClearDateBtn');
  const calPreviewEl = document.getElementById('dCalendarPreview');
  const shortDayInp = document.getElementById('dShort');
  const titleInp = document.getElementById('dTitle');
  let lastAutoTitle = initDateParts ? `Day ${displayDayNum} · ${initDateParts.fullDateLabel}` : '';

  const isAutoDateTitlePattern = (val) => {
    const trimmed = String(val || '').trim();
    if (!trimmed) return true;
    if (lastAutoTitle && trimmed === lastAutoTitle) return true;
    if (/^Day\s+\d+\s*[·\-:]?\s*$/i.test(trimmed)) return true;
    if (/^Day\s+\d+\s*[·\-:]\s*(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),?\s+[A-Za-z]{3,9}\s+\d{1,2}(?:,?\s*\d{4})?$/i.test(trimmed)) {
      return true;
    }
    return false;
  };

  isoDateInp?.addEventListener('change', () => {
    dateExplicitlyCleared = false;
    const parts = formatIsoDateParts(isoDateInp.value);
    if (!parts) {
      if (calPreviewEl) {
        calPreviewEl.className = 'text-[11px] leading-snug text-white/45';
        calPreviewEl.textContent = 'No calendar date (placed at end of trip).';
      }
      return;
    }

    if (shortDayInp) shortDayInp.value = parts.shortDay;

    if (titleInp && isAutoDateTitlePattern(titleInp.value)) {
      const nextAuto = `Day ${displayDayNum} · ${parts.fullDateLabel}`;
      titleInp.value = nextAuto;
      lastAutoTitle = nextAuto;
    }

    if (calPreviewEl) {
      calPreviewEl.className = 'text-[11px] leading-snug text-sky-200/90 font-medium';
      calPreviewEl.textContent = `${parts.fullDateLabel}, ${parts.year} · Auto-sorted by date`;
    }
  });

  clearDateBtn?.addEventListener('click', () => {
    dateExplicitlyCleared = true;
    if (isoDateInp) isoDateInp.value = '';
    if (calPreviewEl) {
      calPreviewEl.className = 'text-[11px] leading-snug text-white/45';
      calPreviewEl.textContent = 'No calendar date (placed at end of trip).';
    }
  });

  dayLocationPicker = attachVerifiedLocationPicker({
    inputId: 'dLoc',
    verifyBtnId: 'dVerifyLocBtn',
    suggestionsId: 'dLocSuggestions',
    statusId: 'dLocVerifyStatus',
    initialLocation: existing ? existing.location : '',
    initialFullName: existing ? (existing.locationFullName || existing.location) : '',
    initialCoords: existing ? existing.locationCoords : null
  });

  const sceneSelect = document.getElementById('dScene');
  const customBox = document.getElementById('customPhotoBox');
  const cardUrlInp = document.getElementById('dCustomCardUrl');
  const bgUrlInp = document.getElementById('dCustomBgUrl');
  const cardPreview = document.getElementById('previewCustomCard');
  const bgPreview = document.getElementById('previewCustomBg');

  sceneSelect?.addEventListener('change', () => {
    if (sceneSelect.value === 'custom') {
      customBox.classList.remove('hidden');
    } else {
      customBox.classList.add('hidden');
    }
  });

  cardUrlInp?.addEventListener('input', () => {
    const val = cardUrlInp.value.trim();
    cardPreview.src = val || 'https://placehold.co/96x64/16171d/94a3b8?text=Card';
  });

  bgUrlInp?.addEventListener('input', () => {
    const val = bgUrlInp.value.trim();
    bgPreview.src = val || 'https://placehold.co/96x64/16171d/94a3b8?text=BG';
  });
}

/**
 * Delete Trip Day Confirmation (Re-Numbers Remaining Days & Cleans Up Synced Budget Rows/Entries)
 */
export function confirmDeleteDay(dayId) {
  const state = appStore.state;
  const day = state.days.find((d) => d.id === dayId);
  if (!day) return;
  const syncedStopsCount = (day.events || []).filter((e) => e.syncToBudget).length;
  openConfirmDeleteModal({
    title: 'Delete Trip Day',
    itemName: day.title,
    detail: syncedStopsCount > 0
      ? `This will permanently remove this day, all ${day.events.length} scheduled stops, and ${syncedStopsCount} synced Budget item${syncedStopsCount === 1 ? '' : 's'}.`
      : `This will permanently remove this day and all ${day.events.length} scheduled stops.`,
    confirmLabel: 'Yes, Delete Day',
    onConfirm: () => {
      state.days = state.days.filter((d) => d.id !== dayId);
      if (appStore.activeCarouselIndex >= state.days.length) {
        appStore.activeCarouselIndex = Math.max(0, state.days.length - 1);
      }
      sortTripDaysByDate(state, { renumberTitles: true });
      updateBackdropForDay(state.days[appStore.activeCarouselIndex]);
      renderForecastStrip();
      renderCarousel();
      renderItinerary();
      plannerHooks.syncBudgetFromSources({ silent: true });
      plannerHooks.renderBudget();
      plannerHooks.renderDashboard();
      syncLiveWeatherForActiveDay();
      scheduleCloudSave();
      showToast('Day deleted');
    }
  });
}

/**
 * ============================================================================
 * SMART ITINERARY STOP MODAL
 * (Unified Categories, Verified Address & Category-Matched Budget Breakdown Sync)
 * ============================================================================
 */
export function openEventModal(dayId, eventId = null, preselectedCategory = null) {
  const state = appStore.state;
  const day = state.days.find((d) => d.id === dayId);
  if (!day) return;

  const existing = eventId ? day.events.find((e) => e.id === eventId) : null;
  if (existing) normalizeEventSchedule(existing);

  const budget = state.budget || {};
  const homeCur = budget.homeCurrency || 'USD';
  const defaultCur = existing?.costCurrency || budget.tripCurrency || homeCur;
  const travelers = Array.isArray(budget.travelers) ? budget.travelers : [];
  const adultTravelers = travelers.filter((t) => t.group === 'adult');
  const splitPool = adultTravelers.length > 0 ? adultTravelers : travelers;
  const travelerById = new Map(travelers.map((t) => [t.id, t]));

  let defaultStart = 9 * 60;
  if (existing) {
    defaultStart = existing.startMinutes;
  } else if (day.events.length > 0) {
    const last = day.events[day.events.length - 1];
    normalizeEventSchedule(last);
    const stepAfterLast = last.durationMinutes > 0 ? last.durationMinutes : TIME_SLOT_STEP;
    defaultStart = roundUpToSlot(last.startMinutes + stepAfterLast, TIME_SLOT_STEP);
  }

  const hasExistingDur = existing && existing.durationMinutes !== null && existing.durationMinutes !== undefined && Number.isFinite(Number(existing.durationMinutes));
  const defaultDuration = hasExistingDur ? Number(existing.durationMinutes) : 60;

  const defaultRes = existing?.reservationMinutes ?? null;
  const defaultFixed = Boolean(existing?.isFixed || defaultRes !== null);
  const defaultCompleted = Boolean(existing?.completed);
  const selectedCat = resolveCategoryKey(preselectedCategory || existing?.category || 'explore');
  const defaultTravelMode = existing?.travelMode || 'auto';

  let verifiedLocationCoords = existing?.locationCoords
    ? { lat: Number(existing.locationCoords.lat), lng: Number(existing.locationCoords.lng) }
    : null;
  const initialLocationText = existing ? (existing.location || '') : '';

  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all';

  const timeSlots = getTimeSlotOptions();
  const startOptionsHtml = timeSlots
    .map((s) => `<option value="${s.value}" class="bg-slate-900" ${s.value === defaultStart ? 'selected' : ''}>${esc(s.label)}</option>`)
    .join('');

  const resOptionsHtml =
    `<option value="" class="bg-slate-900" ${defaultRes === null ? 'selected' : ''}>None (Flexible or Manual)</option>` +
    timeSlots
      .map((s) => `<option value="${s.value}" class="bg-slate-900" ${s.value === defaultRes ? 'selected' : ''}>${esc(s.label)}</option>`)
      .join('');

  const durValues = new Set(DURATION_OPTIONS.map((d) => d.value));
  const mergedDurations = durValues.has(defaultDuration)
    ? DURATION_OPTIONS
    : [...DURATION_OPTIONS, { value: defaultDuration, label: `${defaultDuration} min` }].sort((a, b) => a.value - b.value);

  const durationOptionsHtml = mergedDurations
    .map((d) => `<option value="${d.value}" class="bg-slate-900" ${d.value === defaultDuration ? 'selected' : ''}>${esc(d.label)}</option>`)
    .join('');

  const allCategories = getAllCategories();
  const categoryOptionsHtml = Object.values(allCategories)
    .map((v) => `<option value="${esc(v.id)}" class="bg-slate-900" ${selectedCat === v.id ? 'selected' : ''}>${esc(v.label)}${v.isCustom ? ' ★' : ''}</option>`)
    .join('');

  const rawInitAssignee = existing?.assigneeIds?.[0] || '';
  const rawAssigneeTrv = rawInitAssignee ? travelerById.get(rawInitAssignee) : null;
  const initSplitAdultId = (rawAssigneeTrv && rawAssigneeTrv.group !== 'adult') ? '' : rawInitAssignee;
  const initForTravelerId = existing?.forTravelerId || ((rawAssigneeTrv && rawAssigneeTrv.group !== 'adult') ? rawInitAssignee : '');
  const initPaidBy = existing?.paidById || '';
  const initBudgetTargetId = String(existing?.budgetTargetItemId || '').trim();

  const splitSelectOptions = `<option value="" class="bg-slate-900">Split: All Adults</option>` +
    splitPool.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900" ${initSplitAdultId === t.id ? 'selected' : ''}>${esc(t.name)} Only</option>`).join('');
  const forTravelerSelectOptions = `<option value="" class="bg-slate-900">For: Any / All</option>` +
    travelers.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900" ${initForTravelerId === t.id ? 'selected' : ''}>For: ${esc(t.name)}</option>`).join('');
  const paidBySelectOptions = `<option value="" class="bg-slate-900">Not tracked</option>` +
    splitPool.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900" ${initPaidBy === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');

  openModal({
    title: existing ? 'Edit Itinerary Stop' : 'Add Itinerary Stop',
    bodyHtml: `
      <div class="space-y-4">
        <!-- Live Formatted Time Window Preview -->
        <div class="rounded-2xl bg-gradient-to-r from-orange-500/15 via-sky-500/12 to-indigo-500/15 border border-white/15 px-4 py-3 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-xl bg-black/40 border border-white/15 flex items-center justify-center text-orange-300 shrink-0">${ICONS.clock}</span>
            <div class="min-w-0">
              <div id="evPreviewLabel" class="text-[10px] font-bold uppercase tracking-widest text-white/55">${defaultDuration === 0 ? 'Point in Time · Milestone' : 'Scheduled Time Slot'}</div>
              <div id="evPreviewWindow" class="text-sm sm:text-base font-bold text-white tabular-nums truncate">${esc(formatTimeWindow(defaultStart, defaultDuration))}</div>
            </div>
          </div>
          <span id="evPreviewLockBadge" class="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border ${
            defaultFixed
              ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
              : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
          }">${defaultRes !== null ? 'Reservation · Fixed' : (defaultFixed ? 'Fixed Time' : 'Flexible')}</span>
        </div>

        <!-- Start Time Slot & Duration Pickers -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Start Time Slot</label>
            <select id="evStartSlot" class="${inp} tabular-nums">${startOptionsHtml}</select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Duration</label>
            <select id="evDuration" class="${inp}">${durationOptionsHtml}</select>
          </div>
        </div>

        <!-- Reservation / Appointment Time & Fixed Time Lock Card -->
        <div class="rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5 space-y-3">
          <div class="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <span>${ICONS.calendarClock}</span>
            <span>Reservation / Appointment Time &amp; Lock</span>
          </div>

          <div>
            <label class="block text-[11px] font-medium text-white/65 mb-1">Reservation or Appointment Time <span class="text-white/40">(Automatically locks as Fixed Time)</span></label>
            <select id="evResTime" class="${inp} border-amber-400/30 tabular-nums">${resOptionsHtml}</select>
          </div>

          <label class="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
            <input id="evFixedToggle" type="checkbox" ${defaultFixed ? 'checked' : ''} class="mt-0.5 w-4 h-4 rounded accent-amber-400 cursor-pointer" />
            <div class="text-xs leading-snug">
              <span class="font-semibold text-white flex items-center gap-1.5">
                <span class="text-amber-300">${ICONS.lock}</span>
                <span>Mark as Fixed Time</span>
              </span>
              <p class="text-[11px] text-white/55 mt-0.5">Prevents this activity from automatically shifting when earlier stops move.</p>
            </div>
          </label>
        </div>

        <!-- Unified Shared Category Picker -->
        <div>
          <div class="flex items-center justify-between gap-2 mb-1">
            <label class="block text-xs font-semibold text-white/65">Shared Trip Category &amp; Animation</label>
            <button id="evQuickNewCatBtn" type="button" class="text-[11px] font-semibold text-sky-300 hover:text-sky-200 transition-colors cursor-pointer">+ Manage Categories</button>
          </div>
          <div class="flex items-center gap-2.5">
            <span id="evCatPreviewBadge" class="cat-icon-badge w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"></span>
            <select id="evCat" class="${inp} flex-1">${categoryOptionsHtml}</select>
          </div>
        </div>

        <!-- Verified Location Input with Live Suggestions & Verify Button -->
        <div class="relative space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <label class="block text-xs font-semibold text-sky-300/90">Destination / Location <span class="text-white/40 font-normal">(Pick suggestion or Verify)</span></label>
            <select id="evTravelMode" title="Transit mode arriving at this stop" class="rounded-lg border border-white/15 bg-black/50 px-2 py-0.5 text-[11px] font-semibold text-sky-200 focus:outline-none focus:ring-1 focus:ring-sky-400/50 cursor-pointer">
              <option value="auto" class="bg-slate-900" ${defaultTravelMode === 'auto' ? 'selected' : ''}>Transit: Auto</option>
              <option value="drive" class="bg-slate-900" ${defaultTravelMode === 'drive' ? 'selected' : ''}>Transit: Drive</option>
              <option value="walk" class="bg-slate-900" ${defaultTravelMode === 'walk' ? 'selected' : ''}>Transit: Walk</option>
            </select>
          </div>

          <div class="flex items-center gap-1.5">
            <input
              id="evLocation"
              autocomplete="off"
              placeholder="Type street address or place (e.g. 4050 University Ave, Riverside, CA)"
              class="${inp} border-sky-400/25 flex-1 min-w-0"
              value="${esc(initialLocationText)}"
            />
            <button
              id="evVerifyLocBtn"
              type="button"
              class="px-3 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-xs font-semibold text-sky-100 transition-all cursor-pointer shrink-0"
            >Verify</button>
          </div>

          <!-- Live Address Autocomplete Dropdown -->
          <div id="evLocationSuggestions" class="hidden rounded-2xl border border-sky-400/30 bg-[#141720]/98 backdrop-blur-2xl p-1.5 space-y-1 shadow-2xl shadow-black/70 max-h-52 overflow-y-auto animate-slideDown"></div>

          <!-- Verification Status Message -->
          <div id="evLocVerifyStatus" class="text-[11px] leading-snug ${verifiedLocationCoords && initialLocationText ? 'text-emerald-300' : 'text-white/45'}">
            ${verifiedLocationCoords && initialLocationText
              ? '✓ Exact map pin verified for accurate distance & travel time.'
              : 'Tip: Select a suggested address or click Verify to lock in the exact map pin.'}
          </div>
        </div>

        <!-- Optional Cost & Budget Sync Card -->
        <div class="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <label class="inline-flex items-center gap-2 cursor-pointer select-none">
              <input id="evSyncBudget" type="checkbox" ${existing?.syncToBudget ? 'checked' : ''} class="w-4 h-4 rounded accent-emerald-400 cursor-pointer" />
              <span class="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                <span>${ICONS.syncLink}</span>
                <span>Sync Stop Cost to Budget</span>
              </span>
            </label>
            <span class="text-[10px] text-white/45">Auto-updates</span>
          </div>

          <div class="space-y-1">
            <label for="evBudgetTarget" class="block text-[10px] font-semibold text-emerald-200/85">
              Sync Into <span class="text-white/45 font-normal">(Matches selected category)</span>
            </label>
            <select id="evBudgetTarget" class="${inp} py-2 text-xs border-emerald-400/25"></select>
            <div id="evBudgetTargetHint" class="text-[10px] leading-snug text-white/50"></div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label class="block text-[10px] font-semibold text-white/60 mb-1">Currency</label>
              <select id="evCostCurrency" class="${inp} py-2 text-xs">${getSupportedCurrencyOptionsHtml(defaultCur, { budget })}</select>
            </div>
            <div>
              <label class="block text-[10px] font-semibold text-white/60 mb-1">Estimated Cost</label>
              <input id="evEstCost" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" value="${existing?.estimatedCost ?? ''}" class="${inp} py-2 text-xs text-right tabular-nums" />
            </div>
            <div>
              <label class="block text-[10px] font-semibold text-sky-200/80 mb-1">Final Cost</label>
              <input id="evFinalCost" type="number" inputmode="decimal" min="0" step="0.01" placeholder="—" value="${existing?.finalCost ?? ''}" class="${inp} py-2 text-xs text-right tabular-nums border-sky-400/25" />
            </div>
          </div>

          ${travelers.length > 0 ? `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label class="block text-[10px] font-semibold text-white/55 mb-1">Cost Split</label>
                <select id="evCostAssignee" class="${inp} py-2 text-xs">${splitSelectOptions}</select>
              </div>
              <div>
                <label class="block text-[10px] font-semibold text-rose-200/80 mb-1">For Traveler</label>
                <select id="evCostForTraveler" class="${inp} py-2 text-xs border-rose-400/25">${forTravelerSelectOptions}</select>
              </div>
              <div>
                <label class="block text-[10px] font-semibold text-white/55 mb-1">Paid By</label>
                <select id="evCostPaidBy" class="${inp} py-2 text-xs">${paidBySelectOptions}</select>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Activity Details -->
        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1">Activity Details</label>
          <textarea id="evText" rows="3" placeholder="Describe the stop, restaurant, reservation confirmation, or notes..." class="${inp}">${esc(existing ? existing.text : '')}</textarea>
        </div>

        ${existing ? `
          <label class="flex items-center gap-2.5 cursor-pointer select-none pt-1">
            <input id="evCompletedToggle" type="checkbox" ${defaultCompleted ? 'checked' : ''} class="w-4 h-4 rounded accent-emerald-400 cursor-pointer" />
            <span class="text-xs font-medium text-emerald-200">Mark this activity as completed</span>
          </label>
        ` : ''}
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: existing ? 'Save Stop' : 'Add Stop',
        variant: 'primary',
        onClick: () => {
          const startMinutes = Number(document.getElementById('evStartSlot').value);
          const rawDur = Number(document.getElementById('evDuration').value);
          const durationMinutes = Number.isFinite(rawDur) && rawDur >= 0 ? rawDur : 60;
          const resRaw = document.getElementById('evResTime').value;
          const reservationMinutes = resRaw === '' ? null : Number(resRaw);
          const isFixed = reservationMinutes !== null ? true : Boolean(document.getElementById('evFixedToggle').checked);
          const finalStart = reservationMinutes !== null ? reservationMinutes : startMinutes;
          const category = document.getElementById('evCat').value;
          const location = document.getElementById('evLocation').value.trim();
          const travelMode = document.getElementById('evTravelMode')?.value || 'auto';
          const text = document.getElementById('evText').value.trim();
          const completed = existing ? Boolean(document.getElementById('evCompletedToggle')?.checked) : false;

          const syncToBudget = Boolean(document.getElementById('evSyncBudget')?.checked);
          const budgetTargetItemId = syncToBudget
            ? (document.getElementById('evBudgetTarget')?.value || '')
            : '';
          const costCurrency = document.getElementById('evCostCurrency')?.value || homeCur;
          const estRaw = document.getElementById('evEstCost')?.value.trim() || '';
          const finRaw = document.getElementById('evFinalCost')?.value.trim() || '';
          const estimatedCost = estRaw !== '' ? Math.max(0, Number(estRaw) || 0) : null;
          const finalCost = finRaw !== '' ? Math.max(0, Number(finRaw) || 0) : null;
          const assigneeVal = document.getElementById('evCostAssignee')?.value || '';
          const forTravelerId = document.getElementById('evCostForTraveler')?.value || '';
          const paidById = document.getElementById('evCostPaidBy')?.value || '';

          if (!text) return showToast('Please enter activity details', 'error');

          const finalCoords = location ? verifiedLocationCoords : null;
          const snapshot = captureStartSnapshot(day);
          const formattedTime = formatTimeWindow(finalStart, durationMinutes);
          let targetId = existing?.id;

          if (existing) {
            existing.startMinutes = finalStart;
            existing.durationMinutes = durationMinutes;
            existing.time = formattedTime;
            existing.reservationMinutes = reservationMinutes;
            existing.isFixed = isFixed;
            existing.category = category;
            existing.location = location;
            existing.locationCoords = finalCoords;
            existing.travelMode = travelMode;
            existing.text = text;
            existing.completed = completed;
            existing.syncToBudget = syncToBudget;
            existing.budgetTargetItemId = budgetTargetItemId;
            existing.costCurrency = costCurrency;
            existing.estimatedCost = estimatedCost;
            existing.finalCost = finalCost;
            existing.assigneeIds = assigneeVal ? [assigneeVal] : [];
            existing.forTravelerId = forTravelerId;
            existing.paidById = paidById;
          } else {
            targetId = uid('ev');
            day.events.push({
              id: targetId,
              time: formattedTime,
              startMinutes: finalStart,
              durationMinutes,
              reservationMinutes,
              isFixed,
              completed: false,
              category,
              location,
              locationCoords: finalCoords,
              travelMode,
              text,
              syncToBudget,
              budgetTargetItemId,
              costCurrency,
              estimatedCost,
              finalCost,
              assigneeIds: assigneeVal ? [assigneeVal] : [],
              forTravelerId,
              paidById
            });
          }

          day.events.sort((a, b) => a.startMinutes - b.startMinutes);
          const idx = day.events.findIndex((e) => e.id === targetId);
          const shiftedCount = rippleFlexibleActivitiesFrom(day, Math.max(0, idx));

          const changedIds = getChangedEventIds(day, snapshot, [targetId]);
          if (changedIds.length > 0) markShiftedEvents(changedIds);

          closeModal();
          renderCarousel();
          renderItinerary();
          plannerHooks.syncBudgetFromSources();
          refreshTripTravelRoutes();
          scheduleCloudSave();

          const matchedTarget = budgetTargetItemId
            ? (budget.items || []).find((it) => it.id === budgetTargetItemId)
            : null;
          const hasAnyCost = (Number(estimatedCost) > 0) || (finalCost !== null && finalCost >= 0);

          if (shiftedCount > 0) {
            showToast(`${existing ? 'Stop updated' : 'Stop added'} · ${shiftedCount} flexible stop${shiftedCount === 1 ? '' : 's'} auto-adjusted`);
          } else if (syncToBudget && hasAnyCost && matchedTarget) {
            showToast(`${existing ? 'Stop updated' : 'Stop added'} & synced to "${matchedTarget.label}"`);
          } else {
            showToast(syncToBudget && hasAnyCost ? `${existing ? 'Stop updated' : 'Stop added'} & synced to Budget` : (existing ? 'Stop updated' : 'Stop added'));
          }
        }
      }
    ]
  });

  const startSel = document.getElementById('evStartSlot');
  const durSel = document.getElementById('evDuration');
  const resSel = document.getElementById('evResTime');
  const fixedChk = document.getElementById('evFixedToggle');
  const catSel = document.getElementById('evCat');
  const catBadge = document.getElementById('evCatPreviewBadge');
  const previewWin = document.getElementById('evPreviewWindow');
  const previewLabel = document.getElementById('evPreviewLabel');
  const previewLock = document.getElementById('evPreviewLockBadge');

  const locInp = document.getElementById('evLocation');
  const verifyBtn = document.getElementById('evVerifyLocBtn');
  const suggestionsBox = document.getElementById('evLocationSuggestions');
  const statusEl = document.getElementById('evLocVerifyStatus');

  const evSyncChk = document.getElementById('evSyncBudget');
  const evBudgetTargetSel = document.getElementById('evBudgetTarget');
  const evBudgetTargetHint = document.getElementById('evBudgetTargetHint');
  const evEstInp = document.getElementById('evEstCost');
  const evFinInp = document.getElementById('evFinalCost');
  let userTouchedEvSync = Boolean(existing);
  let selectedBudgetTargetId = initBudgetTargetId;

  function updateBudgetTargetHint(matches) {
    if (!evBudgetTargetHint || !evBudgetTargetSel) return;
    const pickedId = evBudgetTargetSel.value;
    const catLabel = getCategoryMeta(catSel?.value || selectedCat).label;

    if (pickedId) {
      const target = matches.find((m) => m.id === pickedId);
      evBudgetTargetHint.className = 'text-[10px] leading-snug text-sky-200/90';
      evBudgetTargetHint.innerHTML = `Adds to <strong class="text-white">${esc(target?.label || 'Expense')}</strong> → Final Detail Breakdown &amp; Splits (uses Final Cost, or Est. if Final is blank).`;
    } else if (matches.length > 0) {
      evBudgetTargetHint.className = 'text-[10px] leading-snug text-white/50';
      evBudgetTargetHint.textContent = `${matches.length} ${catLabel} expense${matches.length === 1 ? '' : 's'} available above, or keep as a separate row.`;
    } else {
      evBudgetTargetHint.className = 'text-[10px] leading-snug text-white/45';
      evBudgetTargetHint.textContent = `No existing "${catLabel}" expense in Budget yet — will sync as a new Budget row.`;
    }
  }

  function refreshBudgetTargetDropdown(preserveId = null) {
    if (!evBudgetTargetSel) return;
    const catKey = catSel?.value || selectedCat;
    const matches = getMatchingBudgetItemsForCategory(catKey, budget);
    const desiredId = preserveId !== null ? preserveId : evBudgetTargetSel.value;
    const validPickedId = matches.some((m) => m.id === desiredId) ? desiredId : '';
    selectedBudgetTargetId = validPickedId;

    let optsHtml = `<option value="" class="bg-slate-900" ${!validPickedId ? 'selected' : ''}>Create Standalone Budget Row</option>`;
    if (matches.length > 0) {
      optsHtml += `<optgroup label="Final Detail Breakdown &amp; Splits (Same Category)" class="bg-slate-900 text-sky-300">`;
      optsHtml += matches.map((m) => {
        const cur = m.currency || homeCur;
        const estText = formatMoney(m.estimated, cur, { compact: true, budget });
        const count = Array.isArray(m.finalEntries) ? m.finalEntries.length : 0;
        const countSuffix = count > 0 ? ` · ${count} detail${count === 1 ? '' : 's'}` : '';
        return `<option value="${esc(m.id)}" class="bg-slate-900" ${validPickedId === m.id ? 'selected' : ''}>↳ ${esc(m.label)} (${esc(estText)} est.${countSuffix})</option>`;
      }).join('');
      optsHtml += `</optgroup>`;
    }

    evBudgetTargetSel.innerHTML = optsHtml;
    updateBudgetTargetHint(matches);
  }

  evBudgetTargetSel?.addEventListener('change', () => {
    selectedBudgetTargetId = evBudgetTargetSel.value;
    if (selectedBudgetTargetId && evSyncChk) {
      evSyncChk.checked = true;
      userTouchedEvSync = true;
    }
    const matches = getMatchingBudgetItemsForCategory(catSel?.value || selectedCat, budget);
    updateBudgetTargetHint(matches);
  });

  evSyncChk?.addEventListener('change', () => {
    userTouchedEvSync = true;
  });
  const autoCheckEvSync = () => {
    if (userTouchedEvSync || !evSyncChk) return;
    if ((evEstInp?.value.trim() !== '') || (evFinInp?.value.trim() !== '')) {
      evSyncChk.checked = true;
    }
  };
  evEstInp?.addEventListener('input', autoCheckEvSync);
  evFinInp?.addEventListener('input', autoCheckEvSync);

  let suggestTimer = null;
  let suggestReqId = 0;

  function setVerifyStatus(text, tone = 'muted') {
    if (!statusEl) return;
    const toneClass = tone === 'ok'
      ? 'text-emerald-300 font-medium'
      : tone === 'warn'
        ? 'text-amber-300 font-medium'
        : tone === 'error'
          ? 'text-rose-300 font-medium'
          : 'text-white/45';
    statusEl.className = `text-[11px] leading-snug ${toneClass}`;
    statusEl.innerHTML = text;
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
        data-loc-sug="${idx}"
        class="w-full text-left flex items-start gap-2.5 px-3 py-2 rounded-xl hover:bg-sky-500/20 border border-transparent hover:border-sky-400/35 transition-all cursor-pointer"
      >
        <span class="text-sky-300 mt-0.5 shrink-0">${ICONS.pin}</span>
        <div class="min-w-0 flex-1">
          <div class="text-xs font-semibold text-white truncate">${esc(item.label)}</div>
          ${item.sublabel ? `<div class="text-[10px] text-white/50 truncate">${esc(item.sublabel)}</div>` : ''}
        </div>
        ${item.exactHouseMatch ? `<span class="px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-[9px] font-bold text-emerald-200 shrink-0">Exact</span>` : ''}
      </button>
    `).join('');

    suggestionsBox.classList.remove('hidden');

    suggestionsBox.querySelectorAll('[data-loc-sug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = list[Number(btn.dataset.locSug)];
        if (!picked) return;
        locInp.value = picked.label;
        verifiedLocationCoords = { lat: picked.lat, lng: picked.lng };
        suggestionsBox.classList.add('hidden');
        setVerifyStatus(`✓ Verified address selected: ${esc(picked.label)}`, 'ok');
      });
    });
  }

  locInp?.addEventListener('input', () => {
    const val = locInp.value.trim();
    verifiedLocationCoords = null;
    clearTimeout(suggestTimer);

    if (val.length < 3 || /^https?:\/\//i.test(val)) {
      suggestionsBox?.classList.add('hidden');
      setVerifyStatus('Tip: Type an address to see verified suggestions or click Verify.', 'muted');
      return;
    }

    setVerifyStatus('Searching verified addresses…', 'muted');
    const reqId = ++suggestReqId;
    suggestTimer = setTimeout(async () => {
      const results = await searchAddressSuggestions(val, day.location || '');
      if (reqId !== suggestReqId) return;
      if (results.length > 0) {
        renderSuggestions(results);
        setVerifyStatus('Select a verified match below or click Verify.', 'muted');
      } else {
        suggestionsBox?.classList.add('hidden');
        setVerifyStatus('No instant matches yet — include city & ZIP, then click Verify.', 'warn');
      }
    }, 380);
  });

  verifyBtn?.addEventListener('click', async () => {
    const val = locInp?.value.trim() || '';
    if (!val) {
      setVerifyStatus('Enter an address or place name first.', 'warn');
      return;
    }
    suggestionsBox?.classList.add('hidden');
    verifyBtn.disabled = true;
    verifyBtn.textContent = 'Checking…';
    setVerifyStatus('Verifying exact map pin…', 'muted');

    const res = await verifyAddress(val, day.location || '');
    verifyBtn.disabled = false;
    verifyBtn.textContent = 'Verify';

    if (res.verified) {
      verifiedLocationCoords = { lat: res.lat, lng: res.lng };
      const applyBtnHtml = res.formatted && res.formatted.toLowerCase() !== val.toLowerCase()
        ? ` <button id="applyFormattedAddrBtn" type="button" class="underline text-sky-300 hover:text-white ml-1 cursor-pointer">Use "${esc(res.formatted)}"</button>`
        : '';
      setVerifyStatus(`✓ ${esc(res.message)}${applyBtnHtml}`, 'ok');
      document.getElementById('applyFormattedAddrBtn')?.addEventListener('click', () => {
        locInp.value = res.formatted;
        setVerifyStatus(`✓ Verified address: ${esc(res.formatted)}`, 'ok');
      });
    } else if (res.partial) {
      verifiedLocationCoords = { lat: res.lat, lng: res.lng };
      setVerifyStatus(`⚠ ${esc(res.message)}`, 'warn');
    } else {
      verifiedLocationCoords = null;
      setVerifyStatus(`✕ ${esc(res.message)}`, 'error');
    }
  });

  function refreshModalPreview() {
    const startVal = Number(startSel.value);
    const rawDur = Number(durSel.value);
    const durVal = Number.isFinite(rawDur) && rawDur >= 0 ? rawDur : 60;
    const hasRes = resSel.value !== '';
    const isLocked = hasRes || fixedChk.checked;

    if (previewLabel) {
      previewLabel.textContent = durVal === 0 ? 'Point in Time · Milestone' : 'Scheduled Time Slot';
    }
    previewWin.textContent = formatTimeWindow(startVal, durVal);
    previewLock.textContent = hasRes ? 'Reservation · Fixed' : (isLocked ? 'Fixed Time' : 'Flexible');
    previewLock.className = `px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border ${
      isLocked
        ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
        : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
    }`;

    const catMeta = getCategoryMeta(catSel.value);
    catBadge.className = `cat-icon-badge ${catMeta.anim || ''} w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${catMeta.color}`;
    catBadge.innerHTML = ICONS[catMeta.icon] || ICONS.stop;
  }

  resSel?.addEventListener('change', () => {
    if (resSel.value !== '') {
      startSel.value = resSel.value;
      fixedChk.checked = true;
    }
    refreshModalPreview();
  });

  startSel?.addEventListener('change', () => {
    if (resSel.value !== '') {
      resSel.value = startSel.value;
    }
    refreshModalPreview();
  });

  durSel?.addEventListener('change', refreshModalPreview);

  fixedChk?.addEventListener('change', () => {
    if (!fixedChk.checked && resSel.value !== '') {
      resSel.value = '';
      showToast('Reservation time cleared — stop is now flexible');
    }
    refreshModalPreview();
  });

  catSel?.addEventListener('change', () => {
    refreshModalPreview();
    refreshBudgetTargetDropdown(selectedBudgetTargetId);
  });

  document.getElementById('evQuickNewCatBtn')?.addEventListener('click', () => {
    openCustomCategoriesModal({ type: 'event', dayId, eventId });
  });

  refreshModalPreview();
  refreshBudgetTargetDropdown(initBudgetTargetId);
}

/**
 * ============================================================================
 * SHARED TRIP CATEGORIES MANAGER MODAL
 * ============================================================================
 */
export function openCustomCategoriesModal(returnContext = null) {
  if (!Array.isArray(appStore.state.customCategories)) {
    appStore.state.customCategories = [];
  }

  const ctx = returnContext
    ? (returnContext.type ? returnContext : { type: 'event', ...returnContext })
    : null;

  let selectedIcon = 'camera';
  let selectedTheme = 'rose';
  let selectedAnim = 'cat-anim-sparkle';

  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40';

  const returnBackToCaller = (newCategoryId = null) => {
    if (!ctx) return;
    if (ctx.type === 'event') {
      openEventModal(ctx.dayId, ctx.eventId, newCategoryId);
    } else if (ctx.type === 'booki') {
      openReservationModal(ctx.reservationId || null, newCategoryId);
    } else if (ctx.type === 'budget') {
      openBudgetModal(ctx.itemId || null);
    }
  };

  const backLabel = ctx?.type === 'event'
    ? 'Back to Stop'
    : ctx?.type === 'booki'
      ? 'Back to Booking'
      : ctx?.type === 'budget'
        ? 'Back to Expense'
        : 'Done';

  const renderModalContent = () => {
    const customs = appStore.state.customCategories || [];
    const existingHtml = customs.length === 0
      ? `<div class="rounded-2xl border border-dashed border-white/12 bg-black/25 p-3.5 text-center text-xs text-white/45">No custom categories yet — build your first shared category below!</div>`
      : customs.map((cat) => {
          const theme = CUSTOM_CATEGORY_THEMES[cat.theme] || CUSTOM_CATEGORY_THEMES.cyan;
          return `
            <div class="flex items-center justify-between gap-2.5 rounded-2xl bg-white/[0.04] border border-white/10 px-3 py-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="cat-icon-badge ${esc(cat.anim || 'cat-anim-sparkle')} w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${theme.color}">
                  ${ICONS[cat.icon] || ICONS.star}
                </span>
                <div class="min-w-0">
                  <div class="text-xs sm:text-sm font-semibold text-white truncate">${esc(cat.label)}</div>
                  <div class="text-[10px] text-white/45">${esc(theme.label)} · Shared in Schedule, Booki &amp; Budget</div>
                </div>
              </div>
              <button type="button" data-del-custom-cat="${esc(cat.id)}" title="Delete Category" class="p-1.5 rounded-lg text-white/45 hover:text-rose-300 hover:bg-rose-500/20 cursor-pointer shrink-0">
                ${ICONS.trash}
              </button>
            </div>
          `;
        }).join('');

    const iconPickerHtml = CUSTOM_CATEGORY_ICON_OPTIONS.map((opt) => `
      <button type="button" data-pick-icon="${opt.key}" title="${esc(opt.label)}" class="flex flex-col items-center justify-center gap-1 p-2 rounded-xl border text-[10px] transition-all cursor-pointer ${
        selectedIcon === opt.key
          ? 'bg-sky-500/25 border-sky-400/60 text-white shadow-md scale-[1.04]'
          : 'bg-black/30 border-white/10 text-white/65 hover:bg-white/10 hover:text-white'
      }">
        <span>${ICONS[opt.key]}</span>
        <span class="truncate max-w-full">${esc(opt.label.split(' ')[0])}</span>
      </button>
    `).join('');

    const themePickerHtml = Object.entries(CUSTOM_CATEGORY_THEMES).map(([k, t]) => `
      <button type="button" data-pick-theme="${k}" class="px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${t.color} ${
        selectedTheme === k ? 'ring-2 ring-white/80 scale-[1.04]' : 'opacity-70 hover:opacity-100'
      }">${esc(t.label)}</button>
    `).join('');

    const animOptionsHtml = CUSTOM_CATEGORY_ANIM_OPTIONS
      .map((a) => `<option value="${a.key}" class="bg-slate-900" ${selectedAnim === a.key ? 'selected' : ''}>${esc(a.label)}</option>`)
      .join('');

    openModal({
      title: 'Shared Trip Categories',
      bodyHtml: `
        <div class="space-y-4">
          <div class="rounded-2xl bg-gradient-to-r from-orange-500/12 via-sky-500/12 to-indigo-500/12 border border-white/15 p-3.5 flex items-center gap-3.5">
            <span id="customCatLiveIcon" class="cat-icon-badge ${selectedAnim} w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${(CUSTOM_CATEGORY_THEMES[selectedTheme] || CUSTOM_CATEGORY_THEMES.rose).color}">
              ${ICONS[selectedIcon]}
            </span>
            <div class="min-w-0 flex-1">
              <div class="text-[10px] font-bold uppercase tracking-widest text-sky-300">Unified Category Preview</div>
              <div id="customCatLiveName" class="text-sm font-bold text-white truncate mt-0.5">Coffee &amp; Bakery</div>
              <div class="text-[11px] text-white/55">Automatically appears in <strong>Day Schedule</strong>, <strong>Booki</strong> &amp; <strong>Budget Estimator</strong></div>
            </div>
          </div>

          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-white/65 mb-1">Category Name</label>
              <input id="newCatName" placeholder="e.g. Coffee Stop, Ski Rentals, Spa Day, Kids Play" class="${inp}" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-white/65 mb-1.5">Pick an Icon</label>
              <div id="catIconGrid" class="grid grid-cols-4 sm:grid-cols-6 gap-1.5">${iconPickerHtml}</div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-white/65 mb-1.5">Glow Color Theme</label>
              <div id="catThemeRow" class="flex flex-wrap gap-1.5">${themePickerHtml}</div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-white/65 mb-1">Live Icon Animation</label>
              <select id="newCatAnim" class="${inp}">${animOptionsHtml}</select>
            </div>
          </div>

          <div class="pt-2 border-t border-white/10 space-y-2">
            <div class="text-[11px] font-bold uppercase tracking-wider text-white/50">Your Shared Custom Categories (${customs.length})</div>
            <div class="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">${existingHtml}</div>
          </div>
        </div>
      `,
      footerButtons: [
        {
          label: backLabel,
          onClick: () => {
            closeModal();
            if (ctx) returnBackToCaller(null);
          }
        },
        {
          label: '+ Create Shared Category',
          variant: 'primary',
          onClick: () => {
            const label = document.getElementById('newCatName').value.trim();
            if (!label) return showToast('Please enter a category name', 'error');
            const newId = uid('cat');
            appStore.state.customCategories.push({
              id: newId,
              label,
              icon: selectedIcon,
              theme: selectedTheme,
              anim: selectedAnim
            });
            scheduleCloudSave();
            renderItinerary();
            plannerHooks.renderReservations();
            plannerHooks.renderBudget();
            showToast(`Created "${label}" across Schedule, Booki & Budget!`);
            if (ctx) {
              closeModal();
              returnBackToCaller(newId);
            } else {
              renderModalContent();
            }
          }
        }
      ]
    });

    const nameInp = document.getElementById('newCatName');
    const animSel = document.getElementById('newCatAnim');
    const liveIcon = document.getElementById('customCatLiveIcon');
    const liveName = document.getElementById('customCatLiveName');

    const updateLivePreview = () => {
      const theme = CUSTOM_CATEGORY_THEMES[selectedTheme] || CUSTOM_CATEGORY_THEMES.rose;
      liveIcon.className = `cat-icon-badge ${selectedAnim} w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${theme.color}`;
      liveIcon.innerHTML = ICONS[selectedIcon] || ICONS.star;
      liveName.textContent = nameInp.value.trim() || 'Coffee & Bakery';
    };

    nameInp?.addEventListener('input', updateLivePreview);
    animSel?.addEventListener('change', () => {
      selectedAnim = animSel.value;
      updateLivePreview();
    });

    document.querySelectorAll('[data-pick-icon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedIcon = btn.dataset.pickIcon;
        document.querySelectorAll('[data-pick-icon]').forEach((b) => {
          const active = b.dataset.pickIcon === selectedIcon;
          b.className = `flex flex-col items-center justify-center gap-1 p-2 rounded-xl border text-[10px] transition-all cursor-pointer ${
            active
              ? 'bg-sky-500/25 border-sky-400/60 text-white shadow-md scale-[1.04]'
              : 'bg-black/30 border-white/10 text-white/65 hover:bg-white/10 hover:text-white'
          }`;
        });
        updateLivePreview();
      });
    });

    document.querySelectorAll('[data-pick-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTheme = btn.dataset.pickTheme;
        document.querySelectorAll('[data-pick-theme]').forEach((b) => {
          const key = b.dataset.pickTheme;
          const t = CUSTOM_CATEGORY_THEMES[key];
          const active = key === selectedTheme;
          b.className = `px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${t.color} ${
            active ? 'ring-2 ring-white/80 scale-[1.04]' : 'opacity-70 hover:opacity-100'
          }`;
        });
        updateLivePreview();
      });
    });

    document.querySelectorAll('[data-del-custom-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delId = btn.dataset.delCustomCat;
        appStore.state.customCategories = appStore.state.customCategories.filter((c) => c.id !== delId);

        appStore.state.days.forEach((d) => {
          (d.events || []).forEach((ev) => {
            if (ev.category === delId) ev.category = 'stop';
          });
        });
        (appStore.state.reservations || []).forEach((res) => {
          if (res.type === delId) res.type = 'stop';
        });
        (appStore.state.budget?.items || []).forEach((item) => {
          if (item.category === delId) item.category = 'stop';
        });
        if (appStore.vaultTypeFilter === delId) {
          appStore.vaultTypeFilter = 'all';
        }

        plannerHooks.syncBudgetFromSources({ silent: true });
        scheduleCloudSave();
        renderItinerary();
        plannerHooks.renderReservations();
        plannerHooks.renderBudget();
        showToast('Shared custom category removed');
        renderModalContent();
      });
    });
  };

  renderModalContent();
}

/**
 * ============================================================================
 * COPY ACTIVITY TO ANOTHER DAY MODAL
 * ============================================================================
 */
export function openCopyToDayModal(sourceDayId, eventId) {
  const days = appStore.state.days;
  const sourceDay = days.find((d) => d.id === sourceDayId);
  const ev = sourceDay?.events.find((e) => e.id === eventId);
  if (!sourceDay || !ev) return;

  const targetDays = days.filter((d) => d.id !== sourceDayId);
  if (targetDays.length === 0) {
    return showToast('Add another day first to copy this activity across days', 'error');
  }

  let selectedTargetDayId = targetDays[0].id;

  const dayCardsHtml = targetDays.map((d) => `
    <button
      type="button"
      data-copy-target-day="${esc(d.id)}"
      class="w-full text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
        d.id === selectedTargetDayId
          ? 'bg-gradient-to-r from-orange-500/20 to-sky-500/20 border-sky-400/55 shadow-md'
          : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/12'
      }"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-semibold text-white truncate">${esc(d.title)}</div>
          <div class="text-[11px] text-white/55 truncate mt-0.5">${esc(d.location || '')} · ${d.events.length} stops</div>
        </div>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/35 border border-white/15 text-sky-200 shrink-0">${esc(d.shortDay)}</span>
      </div>
    </button>
  `).join('');

  openModal({
    title: 'Copy Activity to Another Day',
    bodyHtml: `
      <div class="space-y-4">
        <div class="rounded-2xl bg-black/35 border border-white/12 p-3.5">
          <div class="text-[10px] font-bold uppercase tracking-widest text-orange-300">Activity to Copy</div>
          <div class="text-xs font-bold text-white/80 mt-1">${esc(ev.time)}</div>
          <p class="text-xs sm:text-sm text-white/90 mt-0.5 line-clamp-2">${esc(ev.text)}</p>
        </div>

        <div class="space-y-2">
          <label class="block text-xs font-semibold text-white/65">Choose Destination Day</label>
          <div class="space-y-2 max-h-56 overflow-y-auto pr-0.5">${dayCardsHtml}</div>
        </div>

        <label class="flex items-start gap-2.5 cursor-pointer select-none">
          <input id="copyKeepFixedChk" type="checkbox" ${ev.isFixed ? 'checked' : ''} class="mt-0.5 w-4 h-4 rounded accent-amber-400 cursor-pointer" />
          <div class="text-xs">
            <span class="font-semibold text-white">Keep exact Fixed / Reservation Time (${esc(formatMinutesTo12h(ev.startMinutes))})</span>
            <p class="text-[11px] text-white/50 mt-0.5">Unchecked will automatically fit it into the next open slot on that day.</p>
          </div>
        </label>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: 'Copy to Day',
        variant: 'primary',
        onClick: () => {
          const targetDay = days.find((d) => d.id === selectedTargetDayId);
          if (!targetDay) return;
          const keepFixed = Boolean(document.getElementById('copyKeepFixedChk')?.checked);
          const cloned = copyEventToDay(sourceDay, targetDay, eventId, uid('ev'), keepFixed);
          if (cloned) {
            markShiftedEvents([cloned.id]);
            closeModal();
            renderCarousel();
            renderItinerary();
            plannerHooks.syncBudgetFromSources();
            refreshTripTravelRoutes();
            scheduleCloudSave();
            showToast(`Copied to ${targetDay.shortDay} · ${targetDay.shortDate || targetDay.location}`);
          }
        }
      }
    ]
  });

  document.querySelectorAll('[data-copy-target-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedTargetDayId = btn.dataset.copyTargetDay;
      document.querySelectorAll('[data-copy-target-day]').forEach((b) => {
        const active = b.dataset.copyTargetDay === selectedTargetDayId;
        b.className = `w-full text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
          active
            ? 'bg-gradient-to-r from-orange-500/20 to-sky-500/20 border-sky-400/55 shadow-md'
            : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/12'
        }`;
      });
    });
  });
}

/**
 * ============================================================================
 * TIMELINE QUICK ACTIONS & DRAG-AND-DROP MUTATION HANDLERS
 * ============================================================================
 */
export function deleteEvent(dayId, eventId) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  const ev = day?.events.find((e) => e.id === eventId);
  if (!day || !ev) return;

  const targetItem = ev.syncToBudget && ev.budgetTargetItemId
    ? (appStore.state.budget?.items || []).find((it) => it.id === ev.budgetTargetItemId)
    : null;

  openConfirmDeleteModal({
    title: 'Delete Itinerary Stop',
    itemName: `${ev.time} · ${ev.text}`,
    detail: targetItem
      ? `This will remove this stop from the schedule and automatically remove its synced entry from "${targetItem.label}" in Budget Estimator.`
      : ev.syncToBudget
        ? 'This will remove this stop from the schedule and automatically remove its synced row from Budget Estimator.'
        : 'Do you want to remove this stop from the schedule?',
    onConfirm: () => {
      day.events = day.events.filter((e) => e.id !== eventId);
      renderCarousel();
      renderItinerary();
      plannerHooks.syncBudgetFromSources();
      refreshTripTravelRoutes();
      scheduleCloudSave();
      showToast('Stop removed');
    }
  });
}

export function moveEvent(dayId, eventId, dir) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  if (!day) return;
  const idx = day.events.findIndex((e) => e.id === eventId);
  const target = idx + dir;
  if (idx < 0 || target < 0 || target >= day.events.length) return;
  handleDragReorderEvent(dayId, eventId, target);
}

export function handleDragReorderEvent(dayId, eventId, targetIndex) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  if (!day) return;
  const snapshot = captureStartSnapshot(day);
  const res = reorderEventInDay(day, eventId, targetIndex);
  if (!res.moved) return;

  const changedIds = getChangedEventIds(day, snapshot, [eventId]);
  markShiftedEvents(changedIds);
  renderItinerary();
  plannerHooks.syncBudgetFromSources();
  refreshTripTravelRoutes();
  scheduleCloudSave();

  if (res.shiftedCount > 0) {
    showToast(`Moved stop · ${res.shiftedCount} flexible stop${res.shiftedCount === 1 ? '' : 's'} auto-adjusted`);
  } else {
    showToast(`Moved to ${res.event.time}`);
  }
}

export function handleDragMoveToTimeSlot(dayId, eventId, newStartMinutes) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  if (!day) return;
  const snapshot = captureStartSnapshot(day);
  const res = moveEventToTimeSlot(day, eventId, newStartMinutes);
  if (!res.moved) return;

  const changedIds = getChangedEventIds(day, snapshot, [eventId]);
  markShiftedEvents(changedIds);
  renderItinerary();
  plannerHooks.syncBudgetFromSources();
  refreshTripTravelRoutes();
  scheduleCloudSave();

  const label = formatMinutesTo12h(res.event.startMinutes);
  if (res.shiftedCount > 0) {
    showToast(`Rescheduled to ${label} · ${res.shiftedCount} flexible stop${res.shiftedCount === 1 ? '' : 's'} shifted`);
  } else {
    showToast(`Rescheduled to ${label}`);
  }
}

export function handleDragMoveAcrossDays(sourceDayId, targetDayId, eventId, targetIndex = null) {
  const sourceDay = appStore.state.days.find((d) => d.id === sourceDayId);
  const targetDay = appStore.state.days.find((d) => d.id === targetDayId);
  if (!sourceDay || !targetDay || sourceDay.id === targetDay.id) return;

  const snapshot = captureStartSnapshot(targetDay);
  const res = moveEventAcrossDays(sourceDay, targetDay, eventId, targetIndex);
  if (!res.moved) return;

  const changedIds = getChangedEventIds(targetDay, snapshot, [eventId]);
  markShiftedEvents(changedIds);
  renderCarousel();
  renderForecastStrip();
  renderItinerary();
  plannerHooks.syncBudgetFromSources();
  refreshTripTravelRoutes();
  scheduleCloudSave();

  showToast(`Moved to ${targetDay.shortDay} (${res.event.time})${res.shiftedCount > 0 ? ` · ${res.shiftedCount} shifted` : ''}`);
}

export function duplicateEvent(dayId, eventId) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  if (!day) return;
  const snapshot = captureStartSnapshot(day);
  const res = duplicateEventInDay(day, eventId, uid('ev'));
  if (!res) return;

  const changedIds = getChangedEventIds(day, snapshot, [res.copy.id]);
  markShiftedEvents(changedIds);
  renderCarousel();
  renderItinerary();
  plannerHooks.syncBudgetFromSources();
  refreshTripTravelRoutes();
  scheduleCloudSave();

  showToast(`Duplicated stop (${res.copy.time})${res.shiftedCount > 0 ? ` · ${res.shiftedCount} shifted` : ''}`);
}

export function toggleEventCompleted(dayId, eventId) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  const ev = day?.events.find((e) => e.id === eventId);
  if (!ev) return;
  ev.completed = !ev.completed;
  if (ev.completed) {
    appStore.justCompletedEventId = ev.id;
    setTimeout(() => {
      if (appStore.justCompletedEventId === ev.id) appStore.justCompletedEventId = null;
    }, 700);
  }
  renderItinerary();
  scheduleCloudSave();
  showToast(ev.completed ? 'Activity marked completed!' : 'Activity marked active');
}

export function toggleEventFixed(dayId, eventId) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  const ev = day?.events.find((e) => e.id === eventId);
  if (!ev) return;

  if (ev.isFixed) {
    ev.isFixed = false;
    ev.reservationMinutes = null;
    showToast('Unlocked — activity is now flexible');
  } else {
    ev.isFixed = true;
    showToast(`Locked as Fixed Time (${formatMinutesTo12h(ev.startMinutes)})`);
  }
  renderItinerary();
  scheduleCloudSave();
}

export function toggleEventTravelMode(dayId, eventId, currentRenderedMode = 'driving') {
  const day = appStore.state.days.find((d) => d.id === dayId);
  const ev = day?.events.find((e) => e.id === eventId);
  if (!ev) return;

  const nextMode = currentRenderedMode === 'walking' ? 'drive' : 'walk';
  ev.travelMode = nextMode;
  renderItinerary();
  refreshTripTravelRoutes();
  scheduleCloudSave();
  showToast(`Switched leg to ${nextMode === 'walk' ? 'Walking' : 'Driving'} route`);
}

export function handleAutoFitDay(dayId) {
  const day = appStore.state.days.find((d) => d.id === dayId);
  if (!day) return;
  const snapshot = captureStartSnapshot(day);
  const changes = autoFitDaySchedule(day);
  const changedIds = getChangedEventIds(day, snapshot);
  if (changedIds.length > 0) markShiftedEvents(changedIds);

  renderItinerary();
  refreshTripTravelRoutes();
  scheduleCloudSave();

  if (changes > 0) {
    showToast(`Auto-fitted ${changes} flexible stop${changes === 1 ? '' : 's'} around Fixed Times & travel!`);
  } else {
    showToast('Schedule is already cleanly spaced (Fixed Times remain locked)');
  }
}

/**
 * Reset Current Trip Confirmation
 */
export function confirmResetPlanner() {
  const state = appStore.state;
  const isOriginal = state.id === 'trip-thanksgiving-default';
  openConfirmDeleteModal({
    title: 'Reset Current Trip',
    itemName: isOriginal ? 'Restore Default Thanksgiving Trip' : `Reset "${state.meta.title}"`,
    detail: 'This will restore the default itinerary, Booki reservations, checklist, budget, and clear notes for the active trip (your other saved trips remain safe).',
    confirmLabel: 'Yes, Reset Trip',
    onConfirm: () => {
      const firstDay = state.days[0];
      const fresh = isOriginal
        ? createInitialState()
        : createNewDefaultTrip({
            title: state.meta.title,
            stage: normalizeTripStage(state.stage),
            startLocation: firstDay?.location || 'San Diego, CA',
            startLocationFullName: firstDay?.locationFullName || firstDay?.location || 'San Diego, California, United States',
            startLocationCoords: firstDay?.locationCoords || { lat: 32.7157, lng: -117.1611 }
          });
      fresh.id = state.id;
      const idx = appStore.trips.findIndex((t) => t.id === appStore.activeTripId);
      if (idx >= 0) appStore.trips[idx] = fresh;
      syncActiveTripRef();
      appStore.activeCarouselIndex = 0;
      appStore.showAllDays = false;
      appStore.vaultTypeFilter = 'all';
      appStore.vaultStatusFilter = 'all';
      appStore.budgetActiveTab = 'expenses';
      appStore.budgetSourceFilter = 'all';
      appStore.expandedBudgetIds.clear();
      const track = document.getElementById('carouselTrack');
      if (track) track.dataset.dayIds = '';
      const miniTrack = document.getElementById('dashMiniCarouselTrack');
      if (miniTrack) miniTrack.dataset.dayIds = '';
      updateBackdropForDay(appStore.state.days[0]);
      renderAll();
      prefetchAllDaysWeather();
      prefetchAllCardPhotos();
      refreshExchangeRates();
      refreshTripTravelRoutes();
      scheduleCloudSave();
      showToast('Current trip reset to default');
    }
  });
}
