import {
  ICONS,
  appStore,
  plannerHooks,
  scheduleDashboardRefresh,
  esc,
  getCategoryMeta,
  getStopMapUrl,
  getStopLocationLabel,
  showToast,
  openModal,
  closeModal,
  renderHero
} from './trip-planner.js';

import {
  REAL_CARD_BACKDROPS,
  REAL_THEME_BACKDROPS,
  resolveSceneForDay,
  getCardPhotoUrl,
  renderForecastStrip,
  renderCarousel
} from './trip-spotlight.js';

import {
  RESERVATION_STATUS_META,
  formatBookingDateTime,
  getBookingLinkLabel,
  extractPlainTextFromRichHtml,
  renderReservations,
  renderNotes
} from './trip-booki.js';

import {
  getReadinessStats,
  renderChecklist
} from './trip-checklist.js';

import {
  getCurrencyMeta,
  isValidCurrencyCode,
  formatMoney,
  getItemHomeTotals,
  getBudgetAnalytics,
  convertHomeToCurrency
} from './trip-budget-estimator.js';

import {
  renderBudget
} from './trip-budget-estimator-detail.js';

import {
  getTimeSlotOptions,
  formatMinutesTo12h,
  formatDuration,
  formatDistance,
  analyzeDayTimeline,
  analyzeTripTimeline
} from './trip-timeline-engine.js';

import {
  renderMapify,
  focusEventOnMap
} from './trip-mapify.js';

/**
 * Callback Registry (Connected by main.js so timeline views can trigger creator actions cleanly)
 */
export const detailHooks = {
  openDayModal: () => {},
  confirmDeleteDay: () => {},
  openEventModal: () => {},
  deleteEvent: () => {},
  moveEvent: () => {},
  handleDragReorderEvent: () => {},
  handleDragMoveToTimeSlot: () => {},
  handleDragMoveAcrossDays: () => {},
  duplicateEvent: () => {},
  openCopyToDayModal: () => {},
  toggleEventCompleted: () => {},
  toggleEventFixed: () => {},
  toggleEventTravelMode: () => {},
  handleAutoFitDay: () => {},
  openCustomCategoriesModal: () => {}
};

export function registerDetailHooks(overrides = {}) {
  Object.assign(detailHooks, overrides);
}

/**
 * Active Drag State for Timeline Activity Cards
 */
let activeDragPayload = null;

function clearAllDragVisuals() {
  document.querySelectorAll('[data-drag-card], [data-day-article]').forEach((el) => {
    el.classList.remove('is-dragging', 'is-drop-before', 'is-drop-after', 'is-drag-over');
  });
}

/**
 * Two-Way Sync: Jump from Mapify, Global Search, or Budget straight to the Schedule Timeline Card
 */
export function scrollToTimelineEvent(dayId, eventId) {
  const days = appStore.state.days || [];
  const targetDayIdx = days.findIndex((d) => d.id === dayId);
  if (targetDayIdx === -1) return;

  if (appStore.activeTab !== 'schedule') {
    plannerHooks.setActiveTab('schedule', { preserveScroll: true });
  }

  if (!appStore.showAllDays && appStore.activeCarouselIndex !== targetDayIdx) {
    appStore.activeCarouselIndex = targetDayIdx;
    renderForecastStrip();
    renderCarousel();
    renderItinerary();
  }

  requestAnimationFrame(() => {
    const cards = document.querySelectorAll('[data-drag-card]');
    let targetCard = null;
    cards.forEach((c) => {
      if (c.dataset.day === dayId && c.dataset.event === eventId) {
        targetCard = c;
      }
    });

    if (targetCard) {
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetCard.classList.remove('map-focus-pulse');
      void targetCard.offsetWidth;
      targetCard.classList.add('map-focus-pulse');
    }
  });
}

/**
 * Render Interactive Transit Route Connector (Click to Toggle Walk / Drive)
 */
function renderTransitConnectorHtml(leg) {
  if (!leg) return '';

  if (leg.mode === 'same') {
    return `
      <div class="transit-connector flex items-center gap-2.5 pl-4 sm:pl-6 py-0.5">
        <div class="h-4 transit-road-dash opacity-40"></div>
        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.04] border border-white/10 text-white/55">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-400/80"></span>
          <span>Same area · 0 min transit</span>
        </span>
      </div>
    `;
  }

  if (leg.status === 'unavailable') {
    return `
      <div class="transit-connector flex items-center gap-2.5 pl-4 sm:pl-6 py-0.5">
        <div class="h-4 transit-road-dash opacity-30"></div>
        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.05] border border-white/12 text-white/50">
          <span>${ICONS.route}</span>
          <span>Route unavailable · edit &amp; verify address</span>
        </span>
      </div>
    `;
  }

  const isLoading = leg.status === 'loading';
  const isWalk = leg.mode === 'walking';
  const modeIcon = isWalk ? ICONS.walk : ICONS.drive;
  const modeText = isWalk ? 'walk' : 'drive';
  const switchLabel = isWalk ? 'Switch to Drive' : 'Switch to Walk';
  const warnClass = leg.hasWarning ? 'transit-connector--warning' : '';

  const pillClasses = leg.hasWarning
    ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/50 text-rose-100 warning-pulse'
    : isWalk
      ? 'bg-emerald-500/12 hover:bg-emerald-500/22 border-emerald-400/30 text-emerald-100'
      : 'bg-sky-500/12 hover:bg-sky-500/22 border-sky-400/25 text-sky-200';

  return `
    <div class="transit-connector ${warnClass} flex items-center gap-2.5 pl-4 sm:pl-6 py-0.5">
      <div class="h-6 transit-road-dash shrink-0"></div>
      <button
        type="button"
        data-action="toggle-travel-mode"
        data-day="${esc(leg.dayId || '')}"
        data-event="${esc(leg.eventId || '')}"
        data-mode="${esc(leg.mode || 'driving')}"
        title="From ${esc(leg.fromLocation)} to ${esc(leg.toLocation)} · Click to ${switchLabel.toLowerCase()}"
        class="group/leg inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold backdrop-blur-md transition-all duration-200 cursor-pointer ${pillClasses}"
      >
        <span class="${leg.hasWarning ? 'text-rose-300' : isWalk ? 'text-emerald-300' : 'text-sky-300'} shrink-0">${modeIcon}</span>
        ${isLoading ? `
          <span class="text-white/65 animate-pulse">Calculating route &amp; travel time...</span>
        ` : `
          <span class="tabular-nums">${esc(formatDistance(leg.distanceMiles))}</span>
          <span class="opacity-45">·</span>
          <span class="tabular-nums">${esc(formatDuration(leg.durationMinutes))} ${modeText}</span>
          ${leg.estimated ? `<span class="text-[9px] uppercase tracking-wider opacity-60">(est)</span>` : ''}
          ${leg.skippedUnlocatedStops ? `<span class="text-[10px] font-normal text-white/55">from last location</span>` : ''}
          <span class="hidden sm:inline-block text-[9px] font-medium uppercase tracking-wider px-1.5 py-0.2 rounded-full bg-black/30 text-white/55 group-hover/leg:text-white transition-colors">
            ${isWalk ? 'Drive?' : 'Walk?'}
          </span>
          ${leg.hasWarning ? `
            <span class="inline-flex items-center gap-1 ml-1 px-1.5 py-0.5 rounded-full bg-rose-500/35 text-[10px] font-bold text-white">
              ${ICONS.alert}
              <span>Short ${esc(formatDuration(leg.shortageMinutes))}</span>
            </span>
          ` : ''}
        `}
      </button>
    </div>
  `;
}

/**
 * Render Detailed Interactive Drag & Drop Itinerary Timeline + Unified Mapify Card
 */
export function renderItinerary() {
  const state = appStore.state;
  const budget = state.budget || {};
  const homeCur = budget.homeCurrency || 'USD';
  const container = document.getElementById('itineraryContainer');
  const activeDayPill = document.getElementById('activeDayPill');
  const viewSingleBtn = document.getElementById('viewSingleBtn');
  const viewAllBtn = document.getElementById('viewAllBtn');

  if (!container) return;

  if (viewSingleBtn) {
    viewSingleBtn.className = !appStore.showAllDays
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-white/20 text-white shadow cursor-pointer'
      : 'px-3 py-1 rounded-full text-xs font-medium text-white/60 hover:text-white cursor-pointer';
  }
  if (viewAllBtn) {
    viewAllBtn.className = appStore.showAllDays
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-white/20 text-white shadow cursor-pointer'
      : 'px-3 py-1 rounded-full text-xs font-medium text-white/60 hover:text-white cursor-pointer';
  }

  const tripStats = analyzeTripTimeline(state);
  renderMapify(tripStats);
  scheduleDashboardRefresh();

  if (state.days.length === 0) {
    if (activeDayPill) activeDayPill.textContent = '0 Days';
    container.innerHTML = `<div class="rounded-3xl bg-[#16171d]/75 backdrop-blur-2xl border border-dashed border-white/15 p-10 text-center text-sm text-white/60">Click "Add Day" to start building your itinerary.</div>`;
    return;
  }

  const visibleDays = appStore.showAllDays ? state.days : [state.days[appStore.activeCarouselIndex]];
  if (activeDayPill) {
    activeDayPill.textContent = appStore.showAllDays
      ? `All ${state.days.length} Days`
      : `${state.days[appStore.activeCarouselIndex]?.shortDay} · ${state.days[appStore.activeCarouselIndex]?.shortDate}`;
  }

  const timeSlots = getTimeSlotOptions();

  container.innerHTML = visibleDays.map((day) => {
    const dayStats = tripStats.perDay.get(day.id) || analyzeDayTimeline(day);

    return `
      <article data-day-article="${esc(day.id)}" class="day-drop-zone group/day rounded-3xl bg-[#16171d]/75 backdrop-blur-2xl border border-white/12 shadow-2xl shadow-black/40 overflow-hidden animate-fadeUp">
        <!-- Glass Day Header with Live Travel Summary & Auto-Fit -->
        <div class="px-4 sm:px-7 py-4 sm:py-5 bg-white/[0.04] border-b border-white/10 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-base sm:text-xl font-bold text-white tracking-tight break-words">${esc(day.title)}</h3>
                ${day.tag ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-400/15 border border-sky-400/25 text-sky-300 shrink-0">${esc(day.tag)}</span>` : ''}
              </div>
              <p class="text-xs sm:text-sm text-white/60 mt-0.5 break-words">${esc(day.subtitle)}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" data-action="add-event" data-day="${esc(day.id)}" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-orange-500/85 to-sky-500/85 hover:from-orange-400 hover:to-sky-400 border border-white/20 text-xs font-semibold text-white shadow-md transition-all hover:scale-[1.02] active:scale-95 cursor-pointer">
                ${ICONS.plus}
                <span>Add Stop</span>
              </button>
              <button type="button" data-action="edit-day" data-day="${esc(day.id)}" title="Edit Day" class="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/75 hover:text-white transition-all duration-200 opacity-100 sm:opacity-0 sm:group-hover/day:opacity-100 cursor-pointer">
                ${ICONS.edit}
              </button>
              <button type="button" data-action="delete-day" data-day="${esc(day.id)}" title="Delete Day" class="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 transition-all duration-200 opacity-100 sm:opacity-0 sm:group-hover/day:opacity-100 cursor-pointer">
                ${ICONS.trash}
              </button>
            </div>
          </div>

          <!-- Day Travel Telemetry + Conflict Auto-Fit Strip -->
          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
            <div class="flex flex-wrap items-center gap-2 text-[11px]">
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/35 border border-white/10 text-sky-200 font-medium tabular-nums">
                <span class="text-sky-300">${ICONS.route}</span>
                <span>Day Travel: <strong class="text-white">${esc(formatDistance(dayStats.totalDistanceMiles))}</strong> · <strong class="text-orange-200">${esc(formatDuration(dayStats.totalTravelMinutes))}</strong></span>
                ${dayStats.pendingCount > 0 ? `<span class="text-[10px] text-sky-300/80 animate-pulse">syncing…</span>` : ''}
              </span>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/35 border border-white/10 text-emerald-200 font-medium tabular-nums">
                <span>${dayStats.completedCount}/${dayStats.totalEvents} completed</span>
              </span>
              ${dayStats.warningCount > 0 ? `
                <span class="warning-pulse inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/45 text-rose-200 font-semibold">
                  ${ICONS.alert}
                  <span>${dayStats.warningCount} tight slot${dayStats.warningCount === 1 ? '' : 's'}</span>
                </span>
              ` : ''}
            </div>

            ${dayStats.warningCount > 0 ? `
              <button type="button" data-action="auto-fit-day" data-day="${esc(day.id)}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-500/30 to-sky-500/30 hover:from-amber-500/45 hover:to-sky-500/45 border border-amber-300/40 text-[11px] font-semibold text-white transition-all hover:scale-105 cursor-pointer">
                <span class="text-amber-300">${ICONS.wand}</span>
                <span>Auto-Fit Flexible Times</span>
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Timeline Body -->
        <div data-day-drop-body="${esc(day.id)}" class="p-4 sm:p-7 space-y-5">
          <div class="relative pl-3.5 sm:pl-5 space-y-2.5 before:content-[''] before:absolute before:left-[9px] sm:before:left-[13px] before:top-3 before:bottom-3 before:w-[2px] before:bg-gradient-to-b before:from-orange-400/75 before:via-sky-400/50 before:to-white/10">
            ${day.events.length === 0
              ? `<div class="rounded-2xl border border-dashed border-white/15 bg-black/25 p-6 text-center text-xs text-white/50 ml-3">No stops yet. Click "+ Add Stop" or drag an activity here.</div>`
              : day.events.map((ev, eIdx) => {
                  const cat = getCategoryMeta(ev.category);
                  const isInheritedLoc = !ev.location && dayStats.inheritedEventId === ev.id && Boolean(dayStats.inheritedStartLocation);
                  const displayLocation = ev.location || (isInheritedLoc ? dayStats.inheritedStartLocation : '');
                  const mapUrl = getStopMapUrl(displayLocation);
                  const isVerifiedPin = Boolean(ev.location && ev.locationCoords);
                  const leg = dayStats.legsByEventId.get(ev.id);
                  const warning = dayStats.warningsByEventId.get(ev.id);
                  const isShifted = appStore.justShiftedEventIds.has(ev.id);
                  const isJustDone = appStore.justCompletedEventId === ev.id;
                  const hasDuration = Number(ev.durationMinutes) > 0;

                  const evCostCur = (ev.costCurrency && isValidCurrencyCode(ev.costCurrency, budget))
                    ? ev.costCurrency
                    : homeCur;
                  const hasEvFin = ev.finalCost !== null && ev.finalCost !== '' && ev.finalCost !== undefined && Number.isFinite(Number(ev.finalCost));
                  const hasEvEst = Number(ev.estimatedCost) > 0;
                  const hasEvCost = hasEvFin || hasEvEst;
                  const evCostVal = hasEvFin ? Number(ev.finalCost) : Number(ev.estimatedCost || 0);
                  const evCostTag = hasEvFin ? 'Final' : 'Est.';

                  const cardStates = [
                    'timeline-card rounded-2xl border p-3 sm:p-4 overflow-hidden',
                    ev.isFixed ? 'is-fixed' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.065] hover:border-white/20',
                    ev.completed ? 'is-completed' : '',
                    warning ? 'has-warning' : '',
                    isShifted ? 'just-shifted' : '',
                    isJustDone ? 'just-completed' : ''
                  ].filter(Boolean).join(' ');

                  const nodeDotClass = ev.completed
                    ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.85)]'
                    : warning
                      ? 'bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.9)]'
                      : ev.isFixed
                        ? 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.85)]'
                        : 'bg-gradient-to-br from-orange-400 to-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.6)]';

                  const quickTimeSelectOptions = timeSlots
                    .map((s) => `<option value="${s.value}" class="bg-slate-900 text-white" ${s.value === ev.startMinutes ? 'selected' : ''}>${esc(s.label)}</option>`)
                    .join('');

                  return `
                    ${renderTransitConnectorHtml(leg)}
                    <div class="group relative pl-4 sm:pl-6">
                      <span class="absolute -left-[10px] top-4 w-3.5 h-3.5 rounded-full border-2 border-[#16171d] ${nodeDotClass} group-hover:scale-125 transition-transform duration-200"></span>

                      <div
                        draggable="true"
                        data-drag-card="1"
                        data-day="${esc(day.id)}"
                        data-event="${esc(ev.id)}"
                        data-index="${eIdx}"
                        class="${cardStates}"
                      >
                        <!-- Subtle Category Ambient Light Edge -->
                        <div class="timeline-card-ambient ${cat.ambient || 'bg-gradient-to-r from-sky-400/60 to-transparent'}"></div>

                        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          <div class="flex items-start gap-2 sm:gap-3 min-w-0 flex-1">
                            <!-- Drag Grip + Complete Checkbox Column -->
                            <div class="flex flex-col items-center gap-1.5 pt-0.5 shrink-0">
                              <span title="Drag to reorder or move across days in All Days view" class="drag-handle p-1 rounded-lg text-white/35 hover:text-sky-300 hover:bg-white/10 transition-colors">
                                ${ICONS.grip}
                              </span>
                              <button
                                type="button"
                                data-action="toggle-complete"
                                data-day="${esc(day.id)}"
                                data-event="${esc(ev.id)}"
                                title="${ev.completed ? 'Mark as not completed' : 'Mark as completed'}"
                                class="w-5 h-5 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                                  ev.completed
                                    ? 'bg-gradient-to-br from-emerald-400 to-sky-400 border-transparent text-slate-950 scale-105 shadow-md shadow-emerald-500/30'
                                    : 'border-white/25 bg-black/35 hover:border-emerald-400 text-transparent'
                                }"
                              >${ev.completed ? ICONS.check : ''}</button>
                            </div>

                            <!-- Live Animated Category Badge -->
                            <span title="${esc(cat.label)}" class="cat-icon-badge ${esc(cat.anim || '')} w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 shadow-md ${cat.color}">
                              ${ICONS[cat.icon] || ICONS.stop}
                            </span>

                            <!-- Content Body -->
                            <div class="min-w-0 flex-1 space-y-1.5">
                              <!-- Time Slot Row + Inline Quick Slot Picker + Fixed / Cost Badges -->
                              <div class="flex flex-wrap items-center gap-1.5">
                                <label title="Click to change start time slot" class="relative inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/30 text-xs font-bold tracking-tight text-orange-200 cursor-pointer transition-colors tabular-nums">
                                  <span>${esc(ev.time)}</span>
                                  <select
                                    data-quick-time-day="${esc(day.id)}"
                                    data-quick-time-event="${esc(ev.id)}"
                                    aria-label="Change start time for ${esc(ev.text)}"
                                    class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                  >${quickTimeSelectOptions}</select>
                                </label>

                                ${hasDuration ? `
                                  <span class="px-2 py-0.5 rounded-lg bg-black/30 border border-white/10 text-[10px] font-semibold text-white/60 tabular-nums">
                                    ${esc(formatDuration(ev.durationMinutes))}
                                  </span>
                                ` : ''}

                                ${ev.reservationMinutes !== null ? `
                                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-[10px] font-bold text-amber-200">
                                    ${ICONS.calendarClock}
                                    <span>Reservation · ${esc(formatMinutesTo12h(ev.reservationMinutes))}</span>
                                  </span>
                                ` : ev.isFixed ? `
                                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/18 border border-amber-400/40 text-[10px] font-bold text-amber-200">
                                    ${ICONS.lock}
                                    <span>Fixed Time</span>
                                  </span>
                                ` : `
                                  <span class="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-medium text-white/50">
                                    Flexible
                                  </span>
                                `}

                                <span class="px-2 py-0.5 rounded-full bg-black/25 border border-white/10 text-[10px] font-medium text-white/60">
                                  ${esc(cat.label)}
                                </span>

                                ${hasEvCost ? (ev.syncToBudget ? `
                                  <button
                                    type="button"
                                    data-action="jump-budget"
                                    data-event="${esc(ev.id)}"
                                    title="Synced to Budget Estimator · Click to jump to Budget row"
                                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/18 hover:bg-emerald-500/32 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 transition-all cursor-pointer tabular-nums"
                                  >
                                    <span>${ICONS.syncLink}</span>
                                    <span>${esc(formatMoney(evCostVal, evCostCur, { compact: true, budget }))}</span>
                                    <span class="opacity-75 font-medium">${evCostTag}</span>
                                  </button>
                                ` : `
                                  <span class="px-2 py-0.5 rounded-full bg-white/8 border border-white/15 text-[10px] font-semibold text-white/80 tabular-nums">
                                    ${esc(formatMoney(evCostVal, evCostCur, { compact: true, budget }))} ${evCostTag}
                                  </span>
                                `) : ''}
                              </div>

                              <!-- Activity Description -->
                              <p class="text-sm leading-relaxed break-words transition-all ${ev.completed ? 'line-through text-white/45' : 'text-white/92'}">
                                ${esc(ev.text)}
                              </p>

                              <!-- Location Maps Link + Two-Way Mapify Locate Button -->
                              ${mapUrl ? `
                                <div class="flex flex-wrap items-center gap-1.5">
                                  <a
                                    href="${esc(mapUrl)}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="${isInheritedLoc ? 'Inherited from previous day end location · Edit stop to override' : isVerifiedPin ? `Verified address · Open ${esc(displayLocation)} in Google Maps` : `Open ${esc(displayLocation)} in Google Maps`}"
                                    class="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-full text-[11px] font-medium transition-all duration-200 ${
                                      isInheritedLoc
                                        ? 'bg-sky-500/10 hover:bg-sky-500/20 border border-dashed border-sky-400/35 text-sky-200/85 hover:text-white'
                                        : 'bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/30 hover:border-sky-300/60 text-sky-200 hover:text-white'
                                    }"
                                  >
                                    <span class="${isVerifiedPin ? 'text-emerald-300' : 'text-sky-300'} shrink-0">${ICONS.pin}</span>
                                    ${isInheritedLoc ? `<span class="text-[10px] font-semibold text-orange-200/90 shrink-0">From prev day:</span>` : ''}
                                    <span class="truncate">${esc(getStopLocationLabel(displayLocation))}</span>
                                    <span class="opacity-65 shrink-0">${ICONS.link}</span>
                                  </a>

                                  <button
                                    type="button"
                                    data-action="focus-map"
                                    data-day="${esc(day.id)}"
                                    data-event="${esc(ev.id)}"
                                    title="Locate & highlight this stop on Mapify"
                                    class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-white/[0.07] hover:bg-orange-500/25 border border-white/12 hover:border-orange-400/40 text-white/75 hover:text-white transition-all cursor-pointer shrink-0"
                                  >
                                    <span class="text-orange-300">${ICONS.globe}</span>
                                    <span>Mapify</span>
                                  </button>
                                </div>
                              ` : ''}

                              <!-- Schedule Shortage / Overlap Warning Banner -->
                              ${warning ? `
                                <div class="mt-2 rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-rose-100">
                                  <div class="flex items-start gap-1.5 min-w-0 flex-1">
                                    <span class="text-rose-300 shrink-0 mt-0.5">${ICONS.alert}</span>
                                    <span class="leading-snug">${esc(warning.message)}</span>
                                  </div>
                                  <button type="button" data-action="auto-fit-day" data-day="${esc(day.id)}" class="px-2 py-0.5 rounded-lg bg-rose-500/30 hover:bg-rose-500/50 border border-rose-300/40 text-[10px] font-bold text-white cursor-pointer shrink-0">
                                    Auto-Fit
                                  </button>
                                </div>
                              ` : ''}
                            </div>
                          </div>

                          <!-- Quick Action Toolbar (Lock, Reorder, Duplicate, Copy to Day, Edit, Delete) -->
                          <div class="flex flex-wrap items-center justify-end gap-1 self-end sm:self-start shrink-0 transition-opacity duration-200 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                            <button type="button" data-action="toggle-fixed" data-day="${esc(day.id)}" data-event="${esc(ev.id)}" title="${ev.isFixed ? 'Unlock (make flexible)' : 'Lock as Fixed Time'}" class="p-1.5 rounded-lg transition-colors cursor-pointer ${ev.isFixed ? 'text-amber-300 bg-amber-500/20 hover:bg-amber-500/30' : 'text-white/55 hover:text-amber-200 hover:bg-white/10'}">${ev.isFixed ? ICONS.lock : ICONS.unlock}</button>
                            <button type="button" data-action="move-event" data-dir="-1" data-day="${esc(day.id)}" data-event="${esc(ev.id)}" ${eIdx === 0 ? 'disabled' : ''} title="Move Up" class="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 disabled:opacity-25 cursor-pointer">${ICONS.arrowUp}</button>
                            <button type="button" data-action="move-event" data-dir="1" data-day="${esc(day.id)}" data-event="${esc(ev.id)}" ${eIdx === day.events.length - 1 ? 'disabled' : ''} title="Move Down" class="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 disabled:opacity-25 cursor-pointer">${ICONS.arrowDown}</button>
                            <button type="button" data-action="duplicate-event" data-day="${esc(day.id)}" data-event="${esc(ev.id)}" title="Duplicate Activity" class="p-1.5 rounded-lg text-white/55 hover:text-emerald-300 hover:bg-emerald-500/15 cursor-pointer">${ICONS.copy}</button>
                            <button type="button" data-action="copy-to-day" data-day="${esc(day.id)}" data-event="${esc(ev.id)}" title="Copy to Another Day" class="p-1.5 rounded-lg text-white/55 hover:text-sky-300 hover:bg-sky-500/15 cursor-pointer">${ICONS.copyToDay}</button>
                            <button type="button" data-action="edit-event" data-day="${esc(day.id)}" data-event="${esc(ev.id)}" title="Edit Stop" class="p-1.5 rounded-lg text-white/60 hover:text-sky-300 hover:bg-sky-400/15 cursor-pointer">${ICONS.edit}</button>
                            <button type="button" data-action="delete-event" data-day="${esc(day.id)}" data-event="${esc(ev.id)}" title="Delete Stop" class="p-1.5 rounded-lg text-white/50 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer">${ICONS.trash}</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')
            }
          </div>

          ${day.noteBody ? `
            <div class="group/note rounded-2xl bg-orange-500/10 border border-orange-400/25 p-3.5 sm:p-4 flex items-start justify-between gap-3">
              <div class="flex items-start gap-2.5 min-w-0 text-xs sm:text-sm text-orange-100/90 leading-relaxed break-words">
                <span class="text-orange-300 shrink-0 mt-0.5">${ICONS.info}</span>
                <div class="min-w-0"><strong class="font-bold text-orange-200">${esc(day.noteTitle || 'Tip')}:</strong> ${esc(day.noteBody)}</div>
              </div>
              <button type="button" data-action="edit-day" data-day="${esc(day.id)}" title="Edit Note" class="p-1.5 rounded-lg text-orange-200/70 hover:text-white hover:bg-white/10 shrink-0 transition-opacity duration-200 opacity-100 sm:opacity-0 sm:group-hover/note:opacity-100 cursor-pointer">${ICONS.edit}</button>
            </div>
          ` : ''}
        </div>
      </article>
    `;
  }).join('');

  // 1. Bind Click Actions
  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const { action, day, event, dir, mode } = btn.dataset;
      if (action === 'edit-day') detailHooks.openDayModal(day);
      if (action === 'delete-day') detailHooks.confirmDeleteDay(day);
      if (action === 'add-event') detailHooks.openEventModal(day, null);
      if (action === 'edit-event') detailHooks.openEventModal(day, event);
      if (action === 'delete-event') detailHooks.deleteEvent(day, event);
      if (action === 'move-event') detailHooks.moveEvent(day, event, Number(dir));
      if (action === 'duplicate-event') detailHooks.duplicateEvent(day, event);
      if (action === 'copy-to-day') detailHooks.openCopyToDayModal(day, event);
      if (action === 'toggle-complete') detailHooks.toggleEventCompleted(day, event);
      if (action === 'toggle-fixed') detailHooks.toggleEventFixed(day, event);
      if (action === 'toggle-travel-mode') detailHooks.toggleEventTravelMode(day, event, mode);
      if (action === 'auto-fit-day') detailHooks.handleAutoFitDay(day);
      if (action === 'focus-map') {
        const wasOnMapify = appStore.activeTab === 'mapify';
        if (!wasOnMapify) {
          plannerHooks.setActiveTab('mapify', { preserveScroll: true });
          setTimeout(() => focusEventOnMap(day, event), 210);
        } else {
          focusEventOnMap(day, event);
        }
      }
      if (action === 'jump-budget') plannerHooks.scrollToBudgetRow('schedule', event);
    });
  });

  // 2. Bind Inline Quick Start Time Slot Selectors
  container.querySelectorAll('[data-quick-time-event]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      e.stopPropagation();
      const dayId = sel.dataset.quickTimeDay;
      const eventId = sel.dataset.quickTimeEvent;
      const nextMins = Number(sel.value);
      if (Number.isFinite(nextMins)) {
        detailHooks.handleDragMoveToTimeSlot(dayId, eventId, nextMins);
      }
    });
  });

  // 3. Bind Full Drag & Drop Interactions on Activity Cards
  container.querySelectorAll('[data-drag-card]').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      if (e.target.closest('select, input, textarea, a')) {
        e.preventDefault();
        return;
      }
      activeDragPayload = {
        sourceDayId: card.dataset.day,
        eventId: card.dataset.event,
        sourceIndex: Number(card.dataset.index)
      };
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', JSON.stringify(activeDragPayload));
      } catch (err) {
        // Ignore dataTransfer restriction
      }
      card.classList.add('is-dragging');
    });

    card.addEventListener('dragend', () => {
      activeDragPayload = null;
      clearAllDragVisuals();
    });

    card.addEventListener('dragover', (e) => {
      if (!activeDragPayload) return;
      if (activeDragPayload.eventId === card.dataset.event) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      const rect = card.getBoundingClientRect();
      const isBottomHalf = e.clientY > rect.top + rect.height / 2;
      card.classList.toggle('is-drop-after', isBottomHalf);
      card.classList.toggle('is-drop-before', !isBottomHalf);
    });

    card.addEventListener('dragleave', () => {
      card.classList.remove('is-drop-before', 'is-drop-after');
    });

    card.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!activeDragPayload) return;

      const targetDayId = card.dataset.day;
      const targetEventId = card.dataset.event;
      const hoverIdx = Number(card.dataset.index);
      const rect = card.getBoundingClientRect();
      const dropAfter = e.clientY > rect.top + rect.height / 2;

      const { sourceDayId, eventId, sourceIndex } = activeDragPayload;
      activeDragPayload = null;
      clearAllDragVisuals();

      if (eventId === targetEventId) return;

      if (sourceDayId === targetDayId) {
        let targetIdx = dropAfter ? hoverIdx + 1 : hoverIdx;
        if (sourceIndex < targetIdx) targetIdx -= 1;
        detailHooks.handleDragReorderEvent(targetDayId, eventId, targetIdx);
      } else {
        const insertIdx = dropAfter ? hoverIdx + 1 : hoverIdx;
        detailHooks.handleDragMoveAcrossDays(sourceDayId, targetDayId, eventId, insertIdx);
      }
    });
  });

  // 4. Bind Cross-Day Drop directly onto another Day card (Header or Body in All Days view)
  container.querySelectorAll('[data-day-article]').forEach((articleEl) => {
    const targetDayId = articleEl.dataset.dayArticle;

    articleEl.addEventListener('dragover', (e) => {
      if (!activeDragPayload || activeDragPayload.sourceDayId === targetDayId) return;
      if (e.target.closest('[data-drag-card]')) {
        articleEl.classList.remove('is-drag-over');
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      articleEl.classList.add('is-drag-over');
    });

    articleEl.addEventListener('dragleave', (e) => {
      if (!articleEl.contains(e.relatedTarget)) {
        articleEl.classList.remove('is-drag-over');
      }
    });

    articleEl.addEventListener('drop', (e) => {
      if (!activeDragPayload || activeDragPayload.sourceDayId === targetDayId) return;
      if (e.target.closest('[data-drag-card]')) return;
      e.preventDefault();
      const { sourceDayId, eventId } = activeDragPayload;
      activeDragPayload = null;
      clearAllDragVisuals();
      detailHooks.handleDragMoveAcrossDays(sourceDayId, targetDayId, eventId, null);
    });
  });
}

/**
 * Master Render Function (Refreshes All Dashboard & Tab Modules)
 */
export function renderAll() {
  renderHero();
  renderForecastStrip();
  renderCarousel();
  renderItinerary();
  renderReservations();
  renderChecklist();
  renderBudget();
  renderNotes();
  plannerHooks.renderDashboard();
}

/**
 * ============================================================================
 * GLASSMORPHISM NESTVACA PDF ENGINE (Custom Logo PNG, Multi-FX & Auto-Fit KPIs)
 * ============================================================================
 */
let cachedNestVacaLogoDataUrl = null;

function createFallbackNestVacaLogoCanvas(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const r = size * 0.28;

  const drawRoundedRect = (x, y, w, h, rad) => {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  };

  // Gradient outer ring
  const ringGrad = ctx.createLinearGradient(0, 0, size, size);
  ringGrad.addColorStop(0, '#fb923c');
  ringGrad.addColorStop(0.5, '#fb7185');
  ringGrad.addColorStop(1, '#38bdf8');
  drawRoundedRect(0, 0, size, size, r);
  ctx.fillStyle = ringGrad;
  ctx.fill();

  // Inner dark badge
  const pad = size * 0.06;
  drawRoundedRect(pad, pad, size - pad * 2, size - pad * 2, r * 0.82);
  ctx.fillStyle = '#101522';
  ctx.fill();

  // Cute bird body
  const birdGrad = ctx.createLinearGradient(size * 0.3, size * 0.22, size * 0.72, size * 0.68);
  birdGrad.addColorStop(0, '#7dd3fc');
  birdGrad.addColorStop(0.55, '#38bdf8');
  birdGrad.addColorStop(1, '#818cf8');
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.47, size * 0.21, 0, Math.PI * 2);
  ctx.fillStyle = birdGrad;
  ctx.fill();

  // Eyes & beak
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(size * 0.43, size * 0.44, size * 0.032, 0, Math.PI * 2);
  ctx.arc(size * 0.57, size * 0.44, size * 0.032, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(size * 0.46, size * 0.49);
  ctx.lineTo(size * 0.54, size * 0.49);
  ctx.lineTo(size * 0.5, size * 0.55);
  ctx.closePath();
  ctx.fill();

  // Cozy orange nest
  const nestGrad = ctx.createLinearGradient(size * 0.18, size * 0.6, size * 0.82, size * 0.84);
  nestGrad.addColorStop(0, '#fdba74');
  nestGrad.addColorStop(0.55, '#fb923c');
  nestGrad.addColorStop(1, '#ea580c');
  ctx.beginPath();
  ctx.moveTo(size * 0.2, size * 0.62);
  ctx.quadraticCurveTo(size * 0.5, size * 0.72, size * 0.8, size * 0.62);
  ctx.quadraticCurveTo(size * 0.72, size * 0.83, size * 0.5, size * 0.83);
  ctx.quadraticCurveTo(size * 0.28, size * 0.83, size * 0.2, size * 0.62);
  ctx.closePath();
  ctx.fillStyle = nestGrad;
  ctx.fill();

  return canvas.toDataURL('image/png');
}

function drawRoundedLogoBadgeFromImage(img, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const r = size * 0.24;

  const drawRoundedRect = (x, y, w, h, rad) => {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  };

  // Gradient outer ring matching NestVaca header badge
  const ringGrad = ctx.createLinearGradient(0, 0, size, size);
  ringGrad.addColorStop(0, '#fb923c');
  ringGrad.addColorStop(0.5, '#fb7185');
  ringGrad.addColorStop(1, '#38bdf8');
  drawRoundedRect(0, 0, size, size, r);
  ctx.fillStyle = ringGrad;
  ctx.fill();

  // Clip inner rounded square and cover-fit custom assets/nestvaca-logo.png
  const pad = size * 0.045;
  const innerSize = size - pad * 2;
  ctx.save();
  drawRoundedRect(pad, pad, innerSize, innerSize, r * 0.84);
  ctx.clip();

  ctx.fillStyle = '#101522';
  ctx.fillRect(pad, pad, innerSize, innerSize);

  const scale = Math.max(innerSize / img.naturalWidth, innerSize / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const dx = pad + (innerSize - drawW) / 2;
  const dy = pad + (innerSize - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  return canvas.toDataURL('image/png');
}

async function createNestVacaLogoDataUrl() {
  if (cachedNestVacaLogoDataUrl) return cachedNestVacaLogoDataUrl;

  const candidates = ['../assets/nestvaca-logo.png', './assets/nestvaca-logo.png'];
  for (const url of candidates) {
    const img = await loadImageForCanvas(url, 2500);
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      try {
        cachedNestVacaLogoDataUrl = drawRoundedLogoBadgeFromImage(img, 128);
        return cachedNestVacaLogoDataUrl;
      } catch (err) {
        // Try next candidate or canvas fallback
      }
    }
  }

  cachedNestVacaLogoDataUrl = createFallbackNestVacaLogoCanvas(128);
  return cachedNestVacaLogoDataUrl;
}

function drawNestVacaBrand(doc, x, y, logoDataUrl, { logoSize = 18, fontSize = 11.5, gap = 6 } = {}) {
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', x, y, logoSize, logoSize, 'nestvaca-logo', 'FAST');
    } catch (e) {
      // Fallback if PNG draw fails
    }
  }
  const textX = x + logoSize + gap;
  const baselineY = y + logoSize / 2 + fontSize * 0.34;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);

  doc.setTextColor(253, 186, 116);
  doc.text('Nest', textX, baselineY);
  const nestW = doc.getTextWidth('Nest');

  doc.setTextColor(255, 255, 255);
  doc.text('Vaca', textX + nestW, baselineY);
  const vacaW = doc.getTextWidth('Vaca');

  return logoSize + gap + nestW + vacaW;
}

function loadImageForCanvas(url, timeoutMs = 4500) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function createSpatialBackdropDataUrl(primaryUrl, fallbackUrl) {
  const canvas = document.createElement('canvas');
  canvas.width = 1224;
  canvas.height = 1584;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0d1018';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let img = await loadImageForCanvas(primaryUrl);
  if (!img && fallbackUrl && fallbackUrl !== primaryUrl) {
    img = await loadImageForCanvas(fallbackUrl);
  }

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const dx = (canvas.width - drawW) / 2;
    const dy = (canvas.height - drawH) / 2;

    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = 'blur(2.5px) saturate(1.12) contrast(1.04)';
    }
    ctx.drawImage(img, dx - 12, dy - 12, drawW + 24, drawH + 24);
    ctx.restore();
  } else {
    const fallbackGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    fallbackGrad.addColorStop(0, '#131b2e');
    fallbackGrad.addColorStop(0.45, '#171d2c');
    fallbackGrad.addColorStop(1, '#090c14');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const scrim = ctx.createLinearGradient(0, 0, 0, canvas.height);
  scrim.addColorStop(0, 'rgba(6, 9, 16, 0.50)');
  scrim.addColorStop(0.42, 'rgba(8, 11, 18, 0.42)');
  scrim.addColorStop(0.82, 'rgba(10, 13, 20, 0.78)');
  scrim.addColorStop(1, 'rgba(8, 10, 16, 0.92)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const warmGlow = ctx.createRadialGradient(canvas.width * 0.14, canvas.height * 0.1, 20, canvas.width * 0.14, canvas.height * 0.1, 520);
  warmGlow.addColorStop(0, 'rgba(251, 146, 60, 0.22)');
  warmGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = warmGlow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const skyGlow = ctx.createRadialGradient(canvas.width * 0.88, canvas.height * 0.24, 20, canvas.width * 0.88, canvas.height * 0.24, 560);
  skyGlow.addColorStop(0, 'rgba(56, 189, 248, 0.20)');
  skyGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = skyGlow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  return canvas.toDataURL('image/jpeg', 0.86);
}

async function createRoundedThumbDataUrl(url, fallbackUrl, w = 240, h = 136, radius = 22) {
  let img = await loadImageForCanvas(url, 3200);
  if (!img && fallbackUrl && fallbackUrl !== url) {
    img = await loadImageForCanvas(fallbackUrl, 3200);
  }
  if (!img || !img.naturalWidth) return null;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(w - radius, 0);
  ctx.quadraticCurveTo(w, 0, w, radius);
  ctx.lineTo(w, h - radius);
  ctx.quadraticCurveTo(w, h, w - radius, h);
  ctx.lineTo(radius, h);
  ctx.quadraticCurveTo(0, h, 0, h - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.clip();

  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(0,0,0,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 3;
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

function setPdfAlpha(doc, alpha) {
  if (doc.GState && doc.setGState) {
    doc.setGState(new doc.GState({ opacity: alpha }));
  }
}

function drawGlassCard(doc, x, y, w, h, r = 14, opts = {}) {
  const {
    fillRgb = [18, 21, 30],
    fillAlpha = 0.72,
    tintAlpha = 0.05,
    borderRgb = [255, 255, 255],
    borderAlpha = 0.20,
    borderWidth = 0.85,
    topSheen = true
  } = opts;

  setPdfAlpha(doc, fillAlpha);
  doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  doc.roundedRect(x, y, w, h, r, r, 'F');

  if (tintAlpha > 0) {
    setPdfAlpha(doc, tintAlpha);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, w, h, r, r, 'F');
  }

  if (topSheen && w > 40) {
    setPdfAlpha(doc, 0.22);
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.75);
    doc.line(x + r, y + 0.6, x + w - r, y + 0.6);
  }

  setPdfAlpha(doc, borderAlpha);
  doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
  doc.setLineWidth(borderWidth);
  doc.roundedRect(x, y, w, h, r, r, 'S');

  setPdfAlpha(doc, 1);
}

function drawGradientBar(doc, x, y, w, h, steps = 28) {
  if (w <= 0) return;
  const segW = w / steps;
  for (let i = 0; i < steps; i++) {
    const t = i / Math.max(1, steps - 1);
    const r = Math.round(251 + (56 - 251) * t);
    const g = Math.round(146 + (189 - 146) * t);
    const b = Math.round(60 + (248 - 60) * t);
    doc.setFillColor(r, g, b);
    doc.rect(x + i * segW, y, segW + 0.5, h, 'F');
  }
}

function drawGlassPill(doc, x, y, text, opts = {}) {
  const {
    bgRgb = [255, 255, 255],
    bgAlpha = 0.14,
    borderRgb = [255, 255, 255],
    borderAlpha = 0.26,
    textRgb = [255, 255, 255],
    fontSize = 7.5,
    padX = 8,
    height = 16
  } = opts;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  const textW = doc.getTextWidth(text);
  const pillW = textW + padX * 2;

  setPdfAlpha(doc, bgAlpha);
  doc.setFillColor(bgRgb[0], bgRgb[1], bgRgb[2]);
  doc.roundedRect(x, y, pillW, height, height / 2, height / 2, 'F');

  setPdfAlpha(doc, borderAlpha);
  doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
  doc.setLineWidth(0.6);
  doc.roundedRect(x, y, pillW, height, height / 2, height / 2, 'S');

  setPdfAlpha(doc, 1);
  doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
  doc.text(text, x + padX, y + height / 2 + fontSize * 0.34);

  return pillW;
}

function pdfSafeText(str) {
  return String(str ?? '')
    .replace(/·/g, '•')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/−/g, '-')
    .replace(/→/g, '->')
    .replace(/≈/g, '~')
    .replace(/×/g, 'x')
    .replace(/★/g, '*')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function pdfSafeMoney(amount, currencyCode = 'USD', budget = appStore.state?.budget) {
  const code = String(currencyCode || 'USD').toUpperCase();
  const meta = getCurrencyMeta(code, budget);
  const num = Number(amount) || 0;
  const sign = num < 0 ? '-' : '';
  const formatted = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals
  });
  if (code === 'USD') return `${sign}$${formatted}`;
  if (code === 'GBP') return `${sign}£${formatted}`;
  if (code === 'JPY') return `${sign}¥${formatted}`;
  if (['CAD', 'AUD', 'NZD', 'MXN', 'SGD', 'HKD', 'TWD', 'BRL'].includes(code)) {
    return `${sign}${meta.symbol}${formatted}`;
  }
  if (meta.isCustom && /^[\x20-\x7E]+$/.test(meta.symbol)) {
    return `${sign}${meta.symbol}${formatted}`;
  }
  return `${sign}${code} ${formatted}`;
}

function getPdfReadinessMilestone(percent, total) {
  if (total === 0) return 'NO ITEMS YET';
  if (percent === 100) return 'READY FOR TAKEOFF!';
  if (percent >= 75) return 'ALMOST READY';
  if (percent >= 26) return 'PACKING IN PROGRESS';
  return 'JUST GETTING STARTED';
}

function getActiveTripNumber() {
  const idx = (appStore.trips || []).findIndex((t) => t.id === appStore.activeTripId);
  return idx >= 0 ? idx + 1 : 1;
}

export async function buildTripPdfDocument(onProgress = () => {}) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('PDF library not loaded');
  }

  const state = appStore.state;
  const budget = state.budget || {};
  const tripStats = analyzeTripTimeline(state);
  const budgetAnalytics = getBudgetAnalytics(state);
  const homeCur = budgetAnalytics.homeCur;
  const activeTripCurs = Array.isArray(budgetAnalytics.tripCurrencies) ? budgetAnalytics.tripCurrencies : [];
  const travelers = Array.isArray(budget.travelers) ? budget.travelers : [];
  const travelerById = new Map(travelers.map((t) => [t.id, t]));
  const allBreakdowns = Array.isArray(budgetAnalytics.allTravelerBreakdowns)
    ? budgetAnalytics.allTravelerBreakdowns
    : [];

  const activeDay = state.days[appStore.activeCarouselIndex] || state.days[0];
  const themeKey = resolveSceneForDay(activeDay);
  const activeBgUrl = appStore.currentBackdropUrl || activeDay?.resolvedBgPhoto || REAL_THEME_BACKDROPS[themeKey] || REAL_THEME_BACKDROPS.lights;
  const fallbackBgUrl = REAL_THEME_BACKDROPS[themeKey] || REAL_THEME_BACKDROPS.lights;

  onProgress(18, 'Capturing your live landscape backdrop...', 1);
  const [backdropDataUrl, nestVacaLogoDataUrl] = await Promise.all([
    createSpatialBackdropDataUrl(activeBgUrl, fallbackBgUrl),
    createNestVacaLogoDataUrl()
  ]);

  onProgress(38, 'Styling destination spotlight glass cards...', 2);
  const dayThumbs = await Promise.all(
    state.days.map((d) => {
      const fallbackCard = REAL_CARD_BACKDROPS[resolveSceneForDay(d)] || REAL_CARD_BACKDROPS.desert;
      return createRoundedThumbDataUrl(getCardPhotoUrl(d), fallbackCard);
    })
  );

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentW = pageW - margin * 2;
  let y = 36;

  const paintPageBackdrop = (isFirstPage = false) => {
    doc.addImage(backdropDataUrl, 'JPEG', 0, 0, pageW, pageH, 'spatial-backdrop', 'FAST');

    if (!isFirstPage) {
      drawGlassCard(doc, margin, 20, contentW, 26, 13, {
        fillRgb: [12, 16, 24],
        fillAlpha: 0.66,
        borderAlpha: 0.18,
        topSheen: false
      });
      drawNestVacaBrand(doc, margin + 10, 25, nestVacaLogoDataUrl, {
        logoSize: 16,
        fontSize: 9.8,
        gap: 5.5
      });
    }
  };

  const ensureSpace = (needed = 70) => {
    if (y + needed > pageH - 46) {
      doc.addPage();
      paintPageBackdrop(false);
      y = 60;
      return true;
    }
    return false;
  };

  // ==================== PAGE 1: NESTVACA GLASS HERO ====================
  paintPageBackdrop(true);
  onProgress(60, 'Rendering frosted glass itinerary & timeline...', 2);

  const estTotalFmt = pdfSafeMoney(budgetAnalytics.estTotalHome, homeCur, budget);
  const finTotalFmt = pdfSafeMoney(budgetAnalytics.finTotalHome, homeCur, budget);
  const readiness = getReadinessStats();

  // Measure title & subtitle lines
  const heroTitleText = pdfSafeText(state.meta.title || 'Trip Itinerary');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  const titleLines = doc.splitTextToSize(heroTitleText, contentW - 40).slice(0, 2);

  const subText = pdfSafeText(state.meta.subtitle || '');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const subLines = subText ? doc.splitTextToSize(subText, contentW - 44).slice(0, 3) : [];

  // Measure KPI boxes dynamically so multi-line values (e.g. long Trip Length) never overflow
  const kpiGap = 8;
  const kpiW = (contentW - 40 - kpiGap * 3) / 4;
  const kpiInnerW = kpiW - 18;
  const kpis = [
    { label: 'TRIP LENGTH', val: state.meta.tripLength || '-', accent: [251, 146, 60] },
    { label: 'TOTAL TRAVEL', val: `${formatDistance(tripStats.totalDistanceMiles)} • ${formatDuration(tripStats.totalTravelMinutes)}`, accent: [56, 189, 248] },
    { label: `ESTIMATED (${homeCur})`, val: estTotalFmt, accent: [251, 191, 36] },
    { label: `READY • ${readiness.percent}%`, val: `${finTotalFmt} final`, accent: [52, 211, 153] }
  ];

  const kpiLayouts = kpis.map((k) => {
    const safeVal = pdfSafeText(k.val);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.0);
    let fontSize = 9.0;
    let lines = doc.splitTextToSize(safeVal, kpiInnerW);

    if (lines.length > 1) {
      fontSize = 8.0;
      doc.setFontSize(fontSize);
      lines = doc.splitTextToSize(safeVal, kpiInnerW);
    }
    if (lines.length > 2) {
      fontSize = 7.4;
      doc.setFontSize(fontSize);
      lines = doc.splitTextToSize(safeVal, kpiInnerW).slice(0, 3);
    }

    return { ...k, fontSize, lines, lineHeight: fontSize + 2.2 };
  });

  const maxKpiTextBlockH = Math.max(
    11,
    ...kpiLayouts.map((l) => l.lines.length * l.lineHeight)
  );
  const kpiH = Math.max(40, Math.ceil(24 + maxKpiTextBlockH + 8));

  const titleStartY = y + 58;
  const titleBlockH = titleLines.length * 22;
  const subStartY = titleStartY + (titleLines.length - 1) * 22 + 17;
  const subBlockH = subLines.length * 12;
  const kpiY = subLines.length > 0 ? subStartY + subBlockH + 6 : titleStartY + titleBlockH - 4;
  const heroH = (kpiY - y) + kpiH + 16;

  drawGlassCard(doc, margin, y, contentW, heroH, 18, {
    fillRgb: [16, 19, 28],
    fillAlpha: 0.72,
    tintAlpha: 0.07,
    borderAlpha: 0.28
  });

  drawGradientBar(doc, margin + 20, y + 1, contentW - 40, 2.5);

  // Top Row: NestVaca Brand Logo & Name + Destination & Travel Telemetry Pills
  const brandW = drawNestVacaBrand(doc, margin + 20, y + 14, nestVacaLogoDataUrl, {
    logoSize: 19,
    fontSize: 12,
    gap: 6.5
  });

  let topPillX = margin + 20 + brandW + 12;
  const maxPillRight = margin + contentW - 20;

  if (activeDay?.location) {
    const locPillText = pdfSafeText(`${activeDay.location} • ${activeDay.temp || '72°F'}`);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    const estW = doc.getTextWidth(locPillText) + 16;
    if (topPillX + estW <= maxPillRight) {
      topPillX += drawGlassPill(doc, topPillX, y + 15.5, locPillText, {
        bgRgb: [251, 146, 60],
        bgAlpha: 0.18,
        borderRgb: [253, 186, 116],
        borderAlpha: 0.42,
        textRgb: [254, 215, 170],
        fontSize: 7.2
      }) + 8;
    }
  }

  if (tripStats.totalDistanceMiles > 0 || tripStats.totalTravelMinutes > 0) {
    const travelPillText = pdfSafeText(`TRAVEL: ${formatDistance(tripStats.totalDistanceMiles)} • ${formatDuration(tripStats.totalTravelMinutes)}`);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    const estW = doc.getTextWidth(travelPillText) + 16;
    if (topPillX + estW <= maxPillRight) {
      drawGlassPill(doc, topPillX, y + 15.5, travelPillText, {
        bgRgb: [52, 211, 153],
        bgAlpha: 0.18,
        borderRgb: [110, 231, 183],
        borderAlpha: 0.40,
        textRgb: [167, 243, 208],
        fontSize: 7.0
      });
    }
  }

  // Hero Title & Subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  titleLines.forEach((line, idx) => {
    doc.text(line, margin + 20, titleStartY + idx * 22);
  });

  if (subLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(215, 224, 238);
    doc.text(subLines, margin + 20, subStartY);
  }

  // Hero 4-Card KPI Row (All 4 Cards Share Dynamic Height & Vertically Balanced Values)
  kpiLayouts.forEach((k, idx) => {
    const kx = margin + 20 + idx * (kpiW + kpiGap);
    drawGlassCard(doc, kx, kpiY, kpiW, kpiH, 9, {
      fillRgb: [8, 11, 18],
      fillAlpha: 0.55,
      tintAlpha: 0.04,
      borderAlpha: 0.16,
      topSheen: false
    });

    doc.setFillColor(k.accent[0], k.accent[1], k.accent[2]);
    doc.circle(kx + 10, kpiY + 11.5, 2.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text(pdfSafeText(k.label), kx + 16, kpiY + 13.5, { maxWidth: kpiW - 22 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(k.fontSize);
    doc.setTextColor(255, 255, 255);

    const valAreaTop = kpiY + 20;
    const valAreaH = kpiH - 25;
    const blockH = k.lines.length * k.lineHeight;
    const firstLineY = valAreaTop + Math.max(0, (valAreaH - blockH) / 2) + k.fontSize * 0.78;

    k.lines.forEach((line, lineIdx) => {
      doc.text(line, kx + 9, firstLineY + lineIdx * k.lineHeight);
    });
  });

  y += heroH + 14;

  // Frosted Forecast & Day Overview Strip
  if (state.days.length > 0) {
    const maxStripDays = Math.min(state.days.length, 5);
    const stripGap = 8;
    const cardW = (contentW - stripGap * (maxStripDays - 1)) / maxStripDays;
    const stripH = 54;
    ensureSpace(stripH + 16);

    for (let i = 0; i < maxStripDays; i++) {
      const d = state.days[i];
      const cx = margin + i * (cardW + stripGap);
      const isFocus = i === appStore.activeCarouselIndex;
      drawGlassCard(doc, cx, y, cardW, stripH, 11, {
        fillRgb: isFocus ? [30, 38, 54] : [16, 19, 28],
        fillAlpha: isFocus ? 0.78 : 0.64,
        tintAlpha: isFocus ? 0.09 : 0.04,
        borderRgb: isFocus ? [125, 211, 252] : [255, 255, 255],
        borderAlpha: isFocus ? 0.45 : 0.18
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(255, 255, 255);
      doc.text(pdfSafeText(d.temp || '72°F'), cx + 10, y + 20);

      doc.setFillColor(isFocus ? 56 : 251, isFocus ? 189 : 146, isFocus ? 248 : 60);
      doc.circle(cx + cardW - 12, y + 15, 2.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(186, 230, 253);
      doc.text(pdfSafeText(`${d.shortDay || `DAY ${i + 1}`} • ${d.shortDate || ''}`), cx + 10, y + 34, { maxWidth: cardW - 18 });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(203, 213, 225);
      doc.text(pdfSafeText(d.location || ''), cx + 10, y + 45, { maxWidth: cardW - 18 });
    }

    y += stripH + 18;
  }

  // ==================== DAY-BY-DAY FROSTED GLASS ITINERARY ====================
  state.days.forEach((day, dIdx) => {
    ensureSpace(125);
    const dayStats = tripStats.perDay.get(day.id) || analyzeDayTimeline(day);

    const thumbData = dayThumbs[dIdx];
    const headerH = 62;
    drawGlassCard(doc, margin, y, contentW, headerH, 14, {
      fillRgb: [18, 23, 35],
      fillAlpha: 0.80,
      tintAlpha: 0.07,
      borderRgb: [125, 211, 252],
      borderAlpha: 0.28
    });

    drawGradientBar(doc, margin + 1, y + 10, 3, headerH - 20, 10);

    const textMaxW = thumbData ? contentW - 126 : contentW - 30;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(255, 255, 255);
    doc.text(pdfSafeText(day.title || `Day ${dIdx + 1}`), margin + 16, y + 22, { maxWidth: textMaxW });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(pdfSafeText(day.subtitle || ''), margin + 16, y + 35, { maxWidth: textMaxW });

    let pillX = margin + 16;
    if (day.location) {
      pillX += drawGlassPill(doc, pillX, y + 41, pdfSafeText(`${day.location} • ${day.temp || ''}`), {
        bgRgb: [56, 189, 248],
        bgAlpha: 0.18,
        borderRgb: [125, 211, 252],
        borderAlpha: 0.35,
        textRgb: [186, 230, 253],
        fontSize: 6.8,
        height: 14,
        padX: 7
      }) + 6;
    }
    if (dayStats.totalDistanceMiles > 0 || dayStats.totalTravelMinutes > 0) {
      pillX += drawGlassPill(doc, pillX, y + 41, pdfSafeText(`${formatDistance(dayStats.totalDistanceMiles)} • ${formatDuration(dayStats.totalTravelMinutes)} travel`), {
        bgRgb: [251, 146, 60],
        bgAlpha: 0.16,
        borderRgb: [253, 186, 116],
        borderAlpha: 0.32,
        textRgb: [254, 215, 170],
        fontSize: 6.8,
        height: 14,
        padX: 7
      }) + 6;
    }
    if (day.tag && pillX < margin + textMaxW - 55) {
      drawGlassPill(doc, pillX, y + 41, pdfSafeText(day.tag), {
        bgRgb: [255, 255, 255],
        bgAlpha: 0.12,
        borderRgb: [255, 255, 255],
        borderAlpha: 0.22,
        textRgb: [241, 245, 249],
        fontSize: 6.8,
        height: 14,
        padX: 7
      });
    }

    if (thumbData) {
      try {
        doc.addImage(thumbData, 'PNG', margin + contentW - 98, y + 7, 86, 48);
      } catch (e) {
        // Skip thumbnail gracefully if image decode fails
      }
    }

    y += headerH + 8;

    day.events.forEach((ev, eIdx) => {
      const cat = getCategoryMeta(ev.category);
      const leg = dayStats.legsByEventId.get(ev.id);

      if (leg && leg.mode !== 'same' && Number.isFinite(leg.durationMinutes)) {
        ensureSpace(18);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(leg.hasWarning ? 251 : 125, leg.hasWarning ? 113 : 211, leg.hasWarning ? 133 : 252);
        const legText = pdfSafeText(`  ↓  ${formatDistance(leg.distanceMiles)} • ${formatDuration(leg.durationMinutes)} ${leg.mode === 'walking' ? 'walk' : 'drive'}${leg.hasWarning ? ` (Short ${formatDuration(leg.shortageMinutes)})` : ''}`);
        doc.text(legText, margin + 24, y + 8);
        y += 13;
      }

      const statusPrefix = ev.completed ? '[DONE] ' : '';
      const hasEvFin = ev.finalCost !== null && ev.finalCost !== '' && ev.finalCost !== undefined && Number.isFinite(Number(ev.finalCost));
      const hasEvEst = Number(ev.estimatedCost) > 0;
      const evCostCur = (ev.costCurrency && isValidCurrencyCode(ev.costCurrency, budget)) ? ev.costCurrency : homeCur;
      const evCostSuffix = (hasEvFin || hasEvEst)
        ? ` [${pdfSafeMoney(hasEvFin ? ev.finalCost : ev.estimatedCost, evCostCur, budget)} ${hasEvFin ? 'final' : 'est.'}]`
        : '';

      const evText = pdfSafeText(`${statusPrefix}${ev.text || ''}${evCostSuffix}`);
      const isInherited = !ev.location && dayStats.inheritedEventId === ev.id && Boolean(dayStats.inheritedStartLocation);
      const displayLoc = ev.location || (isInherited ? dayStats.inheritedStartLocation : '');
      const evMapUrl = getStopMapUrl(displayLoc);
      const evLocLabel = evMapUrl ? pdfSafeText(`${isInherited ? 'From prev day: ' : 'Map: '}${getStopLocationLabel(displayLoc)}`) : '';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      const textLines = doc.splitTextToSize(evText, contentW - 144);
      const rowH = Math.max(32, textLines.length * 11.5 + (evMapUrl ? 26 : 16));

      ensureSpace(rowH + 6);

      const railX = margin + 10;
      setPdfAlpha(doc, 0.38);
      doc.setDrawColor(125, 211, 252);
      doc.setLineWidth(1.2);
      if (eIdx < day.events.length - 1) {
        doc.line(railX, y + 14, railX, y + rowH + 6);
      }
      setPdfAlpha(doc, 1);
      doc.setFillColor(cat.rgb[0], cat.rgb[1], cat.rgb[2]);
      doc.circle(railX, y + 14, 3.2, 'F');

      drawGlassCard(doc, margin + 22, y, contentW - 22, rowH, 10, {
        fillRgb: [16, 20, 30],
        fillAlpha: 0.64,
        tintAlpha: 0.04,
        borderRgb: ev.isFixed ? [251, 191, 36] : [255, 255, 255],
        borderAlpha: ev.isFixed ? 0.32 : 0.14,
        topSheen: false
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(253, 186, 116);
      doc.text(pdfSafeText(ev.time || ''), margin + 32, y + 13.5, { maxWidth: 96 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(cat.rgb[0], cat.rgb[1], cat.rgb[2]);
      const metaSub = ev.reservationMinutes !== null
        ? `${cat.label.toUpperCase()} • RES`
        : ev.isFixed
          ? `${cat.label.toUpperCase()} • FIXED`
          : cat.label.toUpperCase();
      doc.text(pdfSafeText(metaSub), margin + 32, y + 23.5, { maxWidth: 96 });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(ev.completed ? 148 : 241, ev.completed ? 163 : 245, ev.completed ? 184 : 249);
      doc.text(textLines, margin + 132, y + 14);

      if (evMapUrl) {
        const locY = y + 14 + textLines.length * 11.5 + 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(125, 211, 252);
        const locTrunc = doc.splitTextToSize(evLocLabel, contentW - 148)[0] || evLocLabel;
        doc.text(locTrunc, margin + 132, locY);
        doc.link(margin + 130, locY - 8, Math.min(doc.getTextWidth(locTrunc) + 6, contentW - 144), 11, { url: evMapUrl });
      }

      y += rowH + 5;
    });

    if (day.noteBody) {
      const noteFull = pdfSafeText(`${day.noteTitle || 'Tip'}: ${day.noteBody}`);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      const noteLines = doc.splitTextToSize(noteFull, contentW - 44);
      const boxH = noteLines.length * 11 + 16;
      ensureSpace(boxH + 12);

      drawGlassCard(doc, margin + 22, y + 2, contentW - 22, boxH, 10, {
        fillRgb: [46, 26, 14],
        fillAlpha: 0.72,
        tintAlpha: 0.04,
        borderRgb: [251, 146, 60],
        borderAlpha: 0.42,
        topSheen: false
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(254, 215, 170);
      doc.text(noteLines, margin + 34, y + 14);
      y += boxH + 16;
    } else {
      y += 12;
    }
  });

  // ==================== BOOKI GLASS MODULE ====================
  onProgress(74, 'Crafting Booki bookings, budget & splits...', 3);
  const reservationsList = Array.isArray(state.reservations) ? state.reservations : [];
  if (reservationsList.length > 0) {
    ensureSpace(88);
    const cCount = reservationsList.filter((r) => r.status === 'confirmed').length;
    const pCount = reservationsList.filter((r) => r.status === 'pending').length;
    const xCount = reservationsList.filter((r) => r.status === 'cancelled').length;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`Booki (${reservationsList.length})`, margin + 6, y + 18);

    drawGlassPill(
      doc,
      margin + contentW - 210,
      y + 5,
      pdfSafeText(`${cCount} Confirmed • ${pCount} Pending • ${xCount} Cancelled`),
      {
        bgRgb: [255, 255, 255],
        bgAlpha: 0.12,
        borderAlpha: 0.22,
        textRgb: [226, 232, 240],
        fontSize: 6.8,
        height: 15
      }
    );

    y += 28;

    reservationsList.forEach((res) => {
      const tMeta = getCategoryMeta(res.type);
      const sMeta = RESERVATION_STATUS_META[res.status] || RESERVATION_STATUS_META.pending;

      const startFmt = formatBookingDateTime(res.startDate, res.startTime, res.checkIn);
      const endFmt = formatBookingDateTime(res.endDate, res.endTime, res.checkOut);
      const timeSegments = [];
      if (startFmt) timeSegments.push(`${tMeta.startLabel || 'Start'}: ${startFmt}`);
      if (endFmt) timeSegments.push(`${tMeta.endLabel || 'End'}: ${endFmt}`);
      const timeLine = pdfSafeText(timeSegments.join('   •   '));

      const hasResFin = res.finalCost !== null && res.finalCost !== '' && res.finalCost !== undefined && Number.isFinite(Number(res.finalCost));
      const hasResEst = Number(res.estimatedCost) > 0;
      const resCostCur = (res.costCurrency && isValidCurrencyCode(res.costCurrency, budget)) ? res.costCurrency : homeCur;
      const resCostText = (hasResFin || hasResEst)
        ? `Cost: ${pdfSafeMoney(hasResFin ? res.finalCost : res.estimatedCost, resCostCur, budget)} (${hasResFin ? 'Final' : 'Est.'})`
        : '';

      const metaSegments = [];
      if (res.provider) metaSegments.push(res.provider);
      if (res.location) metaSegments.push(res.location);
      if (resCostText) metaSegments.push(resCostText);
      const metaLine = pdfSafeText(metaSegments.join('  •  '));

      const linkLabel = getBookingLinkLabel(res);
      const confUrlLine = [
        res.confirmationNumber ? `Conf #: ${res.confirmationNumber}` : '',
        res.bookingUrl ? `${linkLabel}: ${res.bookingUrl}` : ''
      ].filter(Boolean).join('   •   ');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      const noteLines = res.notes ? doc.splitTextToSize(pdfSafeText(res.notes), contentW - 32) : [];

      const cardH =
        28 +
        (metaLine ? 12 : 0) +
        (timeLine ? 12 : 0) +
        (confUrlLine ? 13 : 0) +
        (noteLines.length > 0 ? noteLines.length * 10.5 + 4 : 0);

      ensureSpace(cardH + 8);

      drawGlassCard(doc, margin, y, contentW, cardH, 11, {
        fillRgb: [16, 20, 30],
        fillAlpha: res.status === 'cancelled' ? 0.56 : 0.74,
        tintAlpha: 0.05,
        borderRgb: sMeta.rgb,
        borderAlpha: 0.34,
        topSheen: false
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(tMeta.rgb[0], tMeta.rgb[1], tMeta.rgb[2]);
      doc.text(pdfSafeText(tMeta.label.toUpperCase()), margin + 14, y + 12);

      const statusText = sMeta.label.toUpperCase();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      const pillW = doc.getTextWidth(statusText) + 14;
      drawGlassPill(doc, margin + contentW - pillW - 12, y + 6, statusText, {
        bgRgb: sMeta.rgb,
        bgAlpha: 0.2,
        borderRgb: sMeta.rgb,
        borderAlpha: 0.5,
        textRgb: sMeta.rgb,
        fontSize: 6.8,
        height: 14,
        padX: 7
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(res.status === 'cancelled' ? 160 : 255, res.status === 'cancelled' ? 170 : 255, res.status === 'cancelled' ? 185 : 255);
      doc.text(pdfSafeText(res.title || ''), margin + 14, y + 23.5, { maxWidth: contentW - pillW - 34 });

      let innerY = y + 34.5;
      if (metaLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(203, 213, 225);
        doc.text(metaLine, margin + 14, innerY, { maxWidth: contentW - 28 });
        innerY += 12;
      }

      if (timeLine) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(253, 186, 116);
        doc.text(timeLine, margin + 14, innerY, { maxWidth: contentW - 28 });
        innerY += 12;
      }

      if (confUrlLine) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(125, 211, 252);
        const safeConfUrl = pdfSafeText(confUrlLine);
        doc.text(safeConfUrl, margin + 14, innerY, { maxWidth: contentW - 28 });
        if (res.bookingUrl) {
          doc.link(margin + 12, innerY - 9, contentW - 24, 12, { url: res.bookingUrl });
        }
        innerY += 13;
      }

      if (noteLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(186, 200, 218);
        doc.text(noteLines, margin + 14, innerY);
      }

      y += cardH + 7;
    });

    y += 8;
  }

  // ==================== BUDGET COMPARISON GLASS MODULE ====================
  onProgress(82, 'Crafting glass budget, traveler roster & checklist...', 3);
  const budgetHeaderH = 62;
  ensureSpace(165);

  const activeBudgetItems = (budget.items || []).filter((i) => !i.isExcluded);
  const estimatedRowsH = activeBudgetItems.reduce((sum, it) => {
    const subCount = Array.isArray(it.finalEntries) ? it.finalEntries.length : 0;
    return sum + (it.note ? 28 : 20) + (subCount * 12);
  }, 0);
  const extraFooterH = (budgetAnalytics.hasBlendedProjection ? 15 : 0) + (activeTripCurs.length * 14);
  const totalBudgetCardH = budgetHeaderH + estimatedRowsH + 56 + extraFooterH;

  if (y + totalBudgetCardH <= pageH - 46) {
    drawGlassCard(doc, margin, y, contentW, totalBudgetCardH, 16, {
      fillRgb: [16, 19, 28],
      fillAlpha: 0.76,
      tintAlpha: 0.06,
      borderAlpha: 0.24
    });
  } else {
    drawGlassCard(doc, margin, y, contentW, 56, 14, {
      fillRgb: [16, 19, 28],
      fillAlpha: 0.76,
      tintAlpha: 0.06,
      borderAlpha: 0.24
    });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(56, 189, 248);
  const curHeaderSuffix = activeTripCurs.length > 0 ? ` -> ${activeTripCurs.join(', ')}` : '';
  doc.text(pdfSafeText(`BUDGET ESTIMATOR • ${homeCur}${curHeaderSuffix}`), margin + 18, y + 18, { maxWidth: contentW - 220 });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('Budget Estimator (Estimated vs. Final)', margin + 18, y + 34);

  const partySummaryText = `${budget.adults || 0} Adults • ${budget.kids || 0} Kids • ${budget.infants || 0} Infant`;
  drawGlassPill(
    doc,
    margin + contentW - 196,
    y + 18,
    pdfSafeText(partySummaryText),
    {
      bgRgb: [255, 255, 255],
      bgAlpha: 0.12,
      borderAlpha: 0.22,
      textRgb: [226, 232, 240],
      fontSize: 7,
      height: 16
    }
  );

  y += 50;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(148, 163, 184);
  doc.text('EXPENSE & DETAILS', margin + 18, y);
  doc.text(`ESTIMATED (${homeCur})`, margin + contentW - 108, y, { align: 'right' });
  doc.setTextColor(125, 211, 252);
  doc.text(`FINAL (${homeCur})`, margin + contentW - 18, y, { align: 'right' });

  setPdfAlpha(doc, 0.16);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.7);
  doc.line(margin + 18, y + 5, margin + contentW - 18, y + 5);
  setPdfAlpha(doc, 1);
  y += 16;

  activeBudgetItems.forEach((item) => {
    const { estHome, finHome } = getItemHomeTotals(item, budget);
    const hasFin = finHome !== null;
    const subEntries = Array.isArray(item.finalEntries) ? item.finalEntries : [];
    const baseRowH = item.note ? 28 : 20;
    const rowH = baseRowH + subEntries.length * 12;

    if (ensureSpace(rowH + 12)) {
      drawGlassCard(doc, margin, y - 6, contentW, rowH + 8, 8, {
        fillRgb: [16, 19, 28],
        fillAlpha: 0.72,
        borderAlpha: 0.15,
        topSheen: false
      });
    }

    const srcPrefix = item.sourceType === 'booki'
      ? '[Booki] '
      : item.sourceType === 'schedule'
        ? `[${item.sourceBadge || 'Schedule'}] `
        : '';

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(248, 250, 252);
    doc.text(pdfSafeText(`${srcPrefix}${item.label || ''}`), margin + 18, y, { maxWidth: contentW - 220 });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(226, 232, 240);
    doc.text(pdfSafeMoney(estHome, homeCur, budget), margin + contentW - 108, y, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    if (hasFin) {
      doc.setTextColor(125, 211, 252);
      doc.text(pdfSafeMoney(finHome, homeCur, budget), margin + contentW - 18, y, { align: 'right' });
    } else {
      doc.setTextColor(100, 116, 139);
      doc.text('-', margin + contentW - 18, y, { align: 'right' });
    }

    let subY = y + 10.5;
    if (item.note) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(148, 163, 184);
      doc.text(pdfSafeText(item.note), margin + 18, subY, { maxWidth: contentW - 210 });
      subY += 11.5;
    }

    if (subEntries.length > 0) {
      subEntries.forEach((entry) => {
        const assignees = (entry.assigneeIds || [])
          .map((id) => travelerById.get(id)?.name)
          .filter(Boolean);
        const splitTag = assignees.length > 0 ? assignees.join(', ') : 'Split All';
        const forName = entry.forTravelerId ? travelerById.get(entry.forTravelerId)?.name : '';
        const tagParts = [splitTag];
        if (forName) tagParts.push(`For: ${forName}`);
        const whoSuffix = ` [${tagParts.join(' • ')}]`;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(186, 230, 253);
        doc.text(pdfSafeText(`• ${entry.detail}${whoSuffix}`), margin + 28, subY, { maxWidth: contentW - 160 });
        doc.setFont('helvetica', 'bold');
        doc.text(pdfSafeMoney(entry.amount, entry.currency || item.currency || homeCur, budget), margin + contentW - 18, subY, { align: 'right' });
        subY += 12;
      });
    }
    y += rowH;
  });

  ensureSpace(64 + extraFooterH);
  setPdfAlpha(doc, 0.22);
  doc.setDrawColor(255, 255, 255);
  doc.line(margin + 18, y, margin + contentW - 18, y);
  setPdfAlpha(doc, 1);

  y += 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Estimated Total (${homeCur})`, margin + 18, y);
  doc.text(estTotalFmt, margin + contentW - 18, y, { align: 'right' });

  y += 16;
  doc.setFontSize(11);
  doc.setTextColor(253, 186, 116);
  doc.text(`Final Cost (${homeCur})`, margin + 18, y);
  doc.setTextColor(125, 211, 252);
  doc.text(finTotalFmt, margin + contentW - 18, y, { align: 'right' });

  if (budgetAnalytics.hasBlendedProjection) {
    y += 15;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(110, 231, 183);
    doc.text(
      pdfSafeText(`Projected Total (Final + Remaining Est.): ${pdfSafeMoney(budgetAnalytics.projectedTotalHome, homeCur, budget)}  •  ${pdfSafeMoney(budgetAnalytics.perPersonAvgHome, homeCur, budget)} / adult`),
      margin + 18,
      y
    );
  }

  activeTripCurs.forEach((code) => {
    const estTrip = convertHomeToCurrency(budgetAnalytics.estTotalHome, code, budget);
    const finTrip = convertHomeToCurrency(budgetAnalytics.finTotalHome, code, budget);
    if (estTrip === null) return;
    ensureSpace(16);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(186, 230, 253);
    doc.text(
      pdfSafeText(`Trip Currency (${code}): Est. ~ ${pdfSafeMoney(estTrip, code, budget)}   •   Final ~ ${pdfSafeMoney(finTrip || 0, code, budget)}`),
      margin + 18,
      y
    );
  });

  y += 24;

  // ==================== ALL TRAVELERS ROSTER & SPEND BREAKDOWN CARD ====================
  if (allBreakdowns.length > 0) {
    const travelerRows = allBreakdowns.map((b) => {
      const trv = b.traveler;
      const addrLine = trv.address ? pdfSafeText(`Address: ${trv.address}`) : '';
      const metaParts = [
        trv.dietary ? `Dietary: ${trv.dietary}` : '',
        trv.gearNeeds ? `Needs: ${trv.gearNeeds}` : '',
        trv.loyalty || '',
        trv.docReady ? 'ID Ready' : '',
        b.isAdult && b.forTotalHome > 0 ? `Direct For ${trv.name}: ${pdfSafeMoney(b.forTotalHome, homeCur, budget)}` : ''
      ].filter(Boolean);
      const metaLine = metaParts.length ? pdfSafeText(metaParts.join(' • ')) : '';
      const rowH = 16 + (addrLine ? 10.5 : 0) + (metaLine ? 10.5 : 0) + (addrLine || metaLine ? 3 : 0);
      return { b, trv, addrLine, metaLine, rowH };
    });

    const settlementsH = budgetAnalytics.settlements.length > 0 ? (8 + budgetAnalytics.settlements.length * 13) : 0;
    const splitCardH = 34 + travelerRows.reduce((acc, r) => acc + r.rowH, 0) + settlementsH;
    ensureSpace(Math.min(splitCardH + 12, pageH - 110));

    drawGlassCard(doc, margin, y, contentW, Math.min(splitCardH, pageH - y - 44), 14, {
      fillRgb: [16, 19, 28],
      fillAlpha: 0.74,
      tintAlpha: 0.05,
      borderAlpha: 0.22
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(56, 189, 248);
    doc.text('TRAVELER ROSTER, ADDRESSES & SPEND BREAKDOWN', margin + 18, y + 16);

    let sy = y + 32;
    travelerRows.forEach(({ b, trv, addrLine, metaLine, rowH }) => {
      if (sy + rowH > pageH - 46) {
        doc.addPage();
        paintPageBackdrop(false);
        sy = 68;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.6);
      doc.setTextColor(255, 255, 255);
      doc.text(pdfSafeText(`${trv.name} (${trv.group.toUpperCase()})`), margin + 18, sy);

      if (b.isAdult) {
        const customTag = b.customEstShare !== null ? ' (Custom)' : '';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(125, 211, 252);
        doc.text(pdfSafeText(`${pdfSafeMoney(b.displayAmount, homeCur, budget)}${customTag}`), margin + contentW - 18, sy, { align: 'right' });
      } else if (b.forTotalHome > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(253, 186, 116);
        doc.text(
          pdfSafeText(`Direct: ${pdfSafeMoney(b.forTotalHome, homeCur, budget)} (Paid by Adults)`),
          margin + contentW - 18,
          sy,
          { align: 'right' }
        );
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(148, 163, 184);
        doc.text('Direct Only (No Est. Share)', margin + contentW - 18, sy, { align: 'right' });
      }

      let lineY = sy + 10.5;
      if (addrLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(203, 213, 225);
        doc.text(addrLine, margin + 24, lineY, { maxWidth: contentW - 44 });
        lineY += 10.5;
      }
      if (metaLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.3);
        doc.setTextColor(148, 163, 184);
        doc.text(metaLine, margin + 24, lineY, { maxWidth: contentW - 44 });
      }

      sy += rowH;
    });

    if (budgetAnalytics.settlements.length > 0) {
      sy += 4;
      budgetAnalytics.settlements.forEach((st) => {
        if (sy + 14 > pageH - 46) {
          doc.addPage();
          paintPageBackdrop(false);
          sy = 68;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(110, 231, 183);
        doc.text(
          pdfSafeText(`Settle Up: ${st.from.name} pays ${st.to.name} ${pdfSafeMoney(st.amount, homeCur, budget)}`),
          margin + 18,
          sy
        );
        sy += 13;
      });
    }

    y = sy + 14;
  }

  // ==================== READINESS CHECKLIST HUB GLASS MODULE ====================
  ensureSpace(100);
  const milestoneText = getPdfReadinessMilestone(readiness.percent, readiness.total);
  const priorityNote = readiness.priorityLeft > 0 ? ` • ${readiness.priorityLeft} MUST-HAVE LEFT` : '';

  drawGlassCard(doc, margin, y, contentW, 48, 14, {
    fillRgb: [16, 19, 28],
    fillAlpha: 0.78,
    tintAlpha: 0.06,
    borderRgb: readiness.percent === 100 && readiness.total > 0 ? [52, 211, 153] : [255, 255, 255],
    borderAlpha: readiness.percent === 100 && readiness.total > 0 ? 0.42 : 0.24
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(readiness.percent === 100 && readiness.total > 0 ? 110 : 56, readiness.percent === 100 && readiness.total > 0 ? 231 : 189, readiness.percent === 100 && readiness.total > 0 ? 183 : 248);
  doc.text(pdfSafeText(`READINESS HUB • ${milestoneText}${priorityNote}`), margin + 16, y + 15, { maxWidth: contentW - 180 });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(`Trip Checklist (${readiness.done} of ${readiness.total} complete)`, margin + 16, y + 31);

  const barW = 140;
  const barX = margin + contentW - barW - 16;
  const barY = y + 22;
  setPdfAlpha(doc, 0.16);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(barX, barY, barW, 7, 3.5, 3.5, 'F');
  setPdfAlpha(doc, 1);
  if (readiness.percent > 0) {
    drawGradientBar(doc, barX, barY, Math.max(8, (barW * readiness.percent) / 100), 7, 16);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(186, 230, 253);
  doc.text(`${readiness.percent}%`, barX + barW, barY - 4, { align: 'right' });

  y += 56;

  (state.checklists || []).forEach((grp) => {
    const grpItems = Array.isArray(grp.items) ? grp.items : [];
    const gDone = grpItems.filter((i) => i.done).length;
    const gTotal = grpItems.length;
    const gAllDone = gTotal > 0 && gDone === gTotal;
    const rowsCount = Math.ceil(gTotal / 2);
    const grpH = 26 + rowsCount * 16 + 10;
    ensureSpace(Math.min(grpH, 90));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    if (gAllDone) {
      doc.setTextColor(110, 231, 183);
    } else {
      doc.setTextColor(253, 186, 116);
    }
    const grpStatusTag = `${gDone}/${gTotal}${gAllDone ? ' • ALL DONE' : ''}`;
    doc.text(pdfSafeText(`${String(grp.title || 'Checklist').toUpperCase()}  (${grpStatusTag})`), margin + 6, y + 8);
    y += 14;

    const colW = (contentW - 10) / 2;
    for (let i = 0; i < gTotal; i += 2) {
      ensureSpace(22);
      const pair = [grpItems[i], grpItems[i + 1]].filter(Boolean);
      pair.forEach((it, colIdx) => {
        const ix = margin + colIdx * (colW + 10);
        const isPriorityOpen = Boolean(it.priority) && !it.done;
        const qtyNum = Math.max(1, Number(it.qty) || 1);
        const trvName = it.travelerId ? travelerById.get(it.travelerId)?.name : '';

        drawGlassCard(doc, ix, y, colW, 18, 7, {
          fillRgb: isPriorityOpen ? [36, 28, 16] : [14, 18, 28],
          fillAlpha: 0.68,
          tintAlpha: 0.03,
          borderAlpha: it.done ? 0.28 : isPriorityOpen ? 0.44 : 0.14,
          borderRgb: it.done ? [56, 189, 248] : isPriorityOpen ? [251, 191, 36] : [255, 255, 255],
          topSheen: false
        });

        if (it.done) {
          doc.setFillColor(56, 189, 248);
          doc.roundedRect(ix + 7, y + 4.5, 9, 9, 2.5, 2.5, 'F');
          doc.setDrawColor(15, 23, 42);
          doc.setLineWidth(1.3);
          doc.line(ix + 9.2, y + 9.2, ix + 11, y + 11);
          doc.line(ix + 11, y + 11, ix + 14.2, y + 7);
        } else {
          setPdfAlpha(doc, isPriorityOpen ? 0.7 : 0.35);
          doc.setDrawColor(isPriorityOpen ? 251 : 255, isPriorityOpen ? 191 : 255, isPriorityOpen ? 36 : 255);
          doc.setLineWidth(0.85);
          doc.roundedRect(ix + 7, y + 4.5, 9, 9, 2.5, 2.5, 'S');
          setPdfAlpha(doc, 1);
        }

        const prioPrefix = isPriorityOpen ? '* ' : '';
        const qtySuffix = qtyNum > 1 ? ` (x${qtyNum})` : '';
        const trvSuffix = trvName ? ` [${trvName}]` : '';
        const fullItemText = pdfSafeText(`${prioPrefix}${it.text || ''}${qtySuffix}${trvSuffix}`);

        doc.setFont('helvetica', isPriorityOpen ? 'bold' : 'normal');
        doc.setFontSize(7.9);
        if (it.done) {
          doc.setTextColor(148, 163, 184);
        } else if (isPriorityOpen) {
          doc.setTextColor(254, 243, 199);
        } else {
          doc.setTextColor(241, 245, 249);
        }
        const labelTrunc = doc.splitTextToSize(fullItemText, colW - 26)[0] || '';
        doc.text(labelTrunc, ix + 21, y + 11.5);
      });
      y += 22;
    }
    y += 8;
  });

  // ==================== PERSONAL TRIP NOTES GLASS CARD ====================
  const notesPlain = state.notesHtml
    ? extractPlainTextFromRichHtml(state.notesHtml)
    : String(state.notes || '').trim();

  if (notesPlain) {
    const noteLines = doc.splitTextToSize(pdfSafeText(notesPlain), contentW - 36);
    const noteCardH = noteLines.length * 12 + 42;
    ensureSpace(Math.min(noteCardH + 12, 130));

    drawGlassCard(doc, margin, y, contentW, noteCardH, 14, {
      fillRgb: [16, 19, 28],
      fillAlpha: 0.76,
      tintAlpha: 0.06,
      borderAlpha: 0.22
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(56, 189, 248);
    doc.text('PERSONAL NOTES', margin + 18, y + 16);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(255, 255, 255);
    doc.text('Personal Trip Notes & Quick Reminders', margin + 18, y + 30);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(226, 232, 240);
    doc.text(noteLines, margin + 18, y + 44);
    y += noteCardH + 14;
  }

  // ==================== PAGE NUMBERS & NESTVACA FOOTER ====================
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    setPdfAlpha(doc, 0.55);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text('NestVaca • Plan With Joy • Travel With Ease', margin, pageH - 20);
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 20, { align: 'right' });
    setPdfAlpha(doc, 1);
  }

  onProgress(100, 'Your Glassmorphism Trip PDF is Ready!', 3);
  return doc;
}

/**
 * Animated Save Trip PDF Modal Flow with Live Theme Preview & Re-Download
 */
export async function openSavePdfFlow() {
  const state = appStore.state;
  const activeDay = state.days[appStore.activeCarouselIndex] || state.days[0];
  const themeKey = resolveSceneForDay(activeDay);
  const previewBgUrl = appStore.currentBackdropUrl || activeDay?.resolvedBgPhoto || REAL_THEME_BACKDROPS[themeKey] || REAL_THEME_BACKDROPS.lights;
  const tripNumber = getActiveTripNumber();
  let generatedDoc = null;
  let generatedFileName = `TRIP - ${tripNumber}.pdf`;

  openModal({
    title: 'Save Trip · Glassmorphism PDF',
    bodyHtml: `
      <div class="py-2 space-y-5 text-center">
        <div class="relative mx-auto w-full h-28 rounded-2xl overflow-hidden border border-white/20 shadow-xl">
          <img src="${esc(previewBgUrl)}" alt="PDF Background Theme" class="w-full h-full object-cover object-center scale-105" />
          <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/30"></div>
          <div class="absolute inset-0 flex flex-col items-center justify-center px-4">
            <div class="w-12 h-12 rounded-2xl bg-black/45 backdrop-blur-xl border border-white/25 flex items-center justify-center shadow-lg mb-1.5">
              <div id="pdfSpinner" class="w-6 h-6 rounded-full border-2 border-white/20 border-t-sky-400 border-r-orange-400 animate-spin"></div>
              <div id="pdfDoneIcon" class="hidden text-emerald-400 scale-125">${ICONS.check}</div>
            </div>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest bg-white/15 border border-white/25 backdrop-blur-md text-sky-100">
              Active Backdrop + Frosted Glass Theme
            </span>
          </div>
        </div>

        <div>
          <h4 id="pdfStatusTitle" class="text-base font-semibold text-white">Capturing your live landscape backdrop...</h4>
          <p id="pdfStatusSub" class="text-xs text-white/60 mt-1">Compositing translucent glass cards, Booki bookings, traveler splits &amp; notes</p>
        </div>

        <div class="relative h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div id="pdfProgressBar" class="relative h-full rounded-full bg-gradient-to-r from-orange-400 via-amber-300 to-sky-400 transition-all duration-500 ease-out" style="width: 12%;">
            <div class="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-shimmer"></div>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2 text-[11px] text-white/50 pt-1">
          <div id="pdfStep1" class="rounded-xl bg-white/10 border border-white/20 py-2 px-2 text-white font-medium transition-all">1. Backdrop</div>
          <div id="pdfStep2" class="rounded-xl bg-white/5 border border-white/10 py-2 px-2 transition-all">2. Glass Cards</div>
          <div id="pdfStep3" class="rounded-xl bg-white/5 border border-white/10 py-2 px-2 transition-all">3. PDF Ready</div>
        </div>
      </div>
    `,
    footerButtons: [
      {
        id: 'pdfRedownloadBtn',
        label: 'Download Again',
        variant: 'primary',
        onClick: () => {
          if (generatedDoc) {
            generatedDoc.save(generatedFileName);
            showToast('Downloading PDF again!');
          }
        }
      },
      { label: 'Close', onClick: closeModal }
    ]
  });

  const redownloadBtn = document.getElementById('pdfRedownloadBtn');
  if (redownloadBtn) redownloadBtn.classList.add('hidden');

  const updateProgress = (pct, titleText, activeStep) => {
    const bar = document.getElementById('pdfProgressBar');
    const statusTitle = document.getElementById('pdfStatusTitle');
    const step2 = document.getElementById('pdfStep2');
    const step3 = document.getElementById('pdfStep3');
    if (bar) bar.style.width = `${pct}%`;
    if (statusTitle && titleText) statusTitle.textContent = titleText;
    if (activeStep >= 2 && step2) {
      step2.className = 'rounded-xl bg-white/10 border border-white/20 py-2 px-2 text-white font-medium transition-all';
    }
    if (activeStep >= 3 && step3) {
      step3.className = 'rounded-xl bg-emerald-500/20 border border-emerald-400/40 py-2 px-2 text-emerald-200 font-semibold transition-all';
    }
  };

  try {
    await new Promise((r) => setTimeout(r, 260));
    generatedDoc = await buildTripPdfDocument(updateProgress);
    generatedFileName = `TRIP - ${getActiveTripNumber()}.pdf`;
    generatedDoc.save(generatedFileName);

    const spinner = document.getElementById('pdfSpinner');
    const doneIcon = document.getElementById('pdfDoneIcon');
    const statusSub = document.getElementById('pdfStatusSub');
    if (spinner) spinner.classList.add('hidden');
    if (doneIcon) doneIcon.classList.remove('hidden');
    if (statusSub) statusSub.textContent = `Downloaded as ${generatedFileName}`;
    if (redownloadBtn) redownloadBtn.classList.remove('hidden');
    showToast(`Saved ${generatedFileName}!`);
  } catch (err) {
    updateProgress(100, 'Ready to Print / Save PDF', 3);
    const statusSub = document.getElementById('pdfStatusSub');
    if (statusSub) statusSub.textContent = 'Use your browser print dialog to save as PDF.';
    window.print();
  }
}
