import {
  appStore,
  registerPlannerHooks,
  renderStaticIcons,
  refreshTripTravelRoutes,
  initCloudSync,
  switchToTrip,
  notifyNestKnotReady,
  flushPendingNestKnotDeepLink,
  showToast,
  copyTextToClipboard,
  closeModal
} from './trip-planner.js';

import {
  normalizeAppLock,
  isTabProtected,
  isAppCurrentlyLocked,
  requireUnlock,
  updateLockUiIndicators,
  openSecuritySettingsModal
} from './trip-security.js';

import {
  renderDashboard,
  updateDashboardClock,
  refreshMiniSpotlightLayout,
  refreshHeroLiveTickers,
  setDashWeatherOpen,
  closeGlobalSearch
} from './trip-dashboard.js';

import {
  registerWeatherHooks,
  setWeatherPanelExpanded,
  refreshWeatherDayNightAuto,
  syncLiveWeatherForActiveDay,
  prefetchAllDaysWeather
} from './trip-weather.js';

import {
  registerSpotlightHooks,
  setActiveCarouselIndex,
  renderForecastStrip,
  renderCarousel,
  updateBackdropForDay,
  prefetchAllCardPhotos,
  checkAndCelebrateVacation
} from './trip-spotlight.js';

import {
  normalizeReservationItem,
  normalizeTripBookiAndNotes,
  setBookiPanelExpanded,
  setNotesPanelExpanded,
  scrollToReservationCard,
  renderReservations,
  openReservationModal,
  initRichNotesEditor,
  extractPlainTextFromRichHtml
} from './trip-booki.js';

import {
  getReadinessStats,
  setChecklistPanelExpanded,
  renderChecklist,
  openChecklistCategoryModal,
  openChecklistTemplatesModal
} from './trip-checklist.js';

import {
  normalizeBudgetState,
  refreshExchangeRates,
  syncBudgetFromSources
} from './trip-budget-estimator.js';

import {
  registerBudgetDetailHooks,
  scrollToBudgetRow,
  renderBudget
} from './trip-budget-estimator-detail.js';

import {
  openBudgetModal,
  openTravelerModal,
  openCurrencySettingsModal
} from './trip-budget-estimator-creator.js';

import {
  registerDetailHooks,
  scrollToTimelineEvent,
  renderItinerary,
  renderAll,
  openSavePdfFlow
} from './trip-planner-detail.js';

import {
  registerMapifyHooks,
  invalidateMapifySize,
  focusEventOnMap
} from './trip-mapify.js';

import {
  openHeroModal,
  openTripsModal,
  openDayModal,
  confirmDeleteDay,
  openEventModal,
  openCustomCategoriesModal,
  openCopyToDayModal,
  deleteEvent,
  moveEvent,
  handleDragReorderEvent,
  handleDragMoveToTimeSlot,
  handleDragMoveAcrossDays,
  duplicateEvent,
  toggleEventCompleted,
  toggleEventFixed,
  toggleEventTravelMode,
  handleAutoFitDay,
  confirmResetPlanner
} from './trip-planner-creator.js';

const VALID_APP_TABS = ['dashboard', 'schedule', 'mapify', 'booki', 'budget', 'checklist'];

const TAB_LABELS = {
  dashboard: 'Dashboard',
  schedule: 'Schedule',
  mapify: 'Mapify',
  booki: 'Booki',
  budget: 'Budget',
  checklist: 'Checklist'
};

/**
 * Sparkle Burst & Happy-Jump Celebration for the NestVaca Header Logo (Matches NestKnot)
 */
function createNestVacaSparkles(x, y) {
  const container = document.getElementById('sparkleContainer');
  if (!container) return;
  for (let i = 0; i < 8; i++) {
    const sp = document.createElement('div');
    sp.className = 'nv-sparkle-particle';
    const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
    const radius = 14 + Math.random() * 28;
    sp.style.left = `${x + Math.cos(angle) * radius}px`;
    sp.style.top = `${y + Math.sin(angle) * radius}px`;
    container.appendChild(sp);
    setTimeout(() => sp.remove(), 900);
  }
}

function triggerNestVacaLogoJump() {
  const logoEl = document.getElementById('nestvaca-brand-logo');
  if (!logoEl) return;
  logoEl.classList.remove('nv-happy-jump');
  void logoEl.offsetWidth;
  logoEl.classList.add('nv-happy-jump');

  const rect = logoEl.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    createNestVacaSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  setTimeout(() => {
    logoEl.classList.remove('nv-happy-jump');
  }, 750);
}

/**
 * Sync Focused Day vs All Days Toggle Pills Across Schedule & Mapify Tabs
 */
function syncMapifyScopeButtons() {
  document.querySelectorAll('[data-mapify-scope]').forEach((btn) => {
    const isAllBtn = btn.dataset.mapifyScope === 'all';
    const isActive = isAllBtn ? appStore.showAllDays : !appStore.showAllDays;
    btn.className = isActive
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-white/20 text-white shadow cursor-pointer'
      : 'px-3 py-1 rounded-full text-xs font-medium text-white/60 hover:text-white cursor-pointer';
  });
}

/**
 * Master Workspace Tab Switcher (Desktop Nav Bar + Mobile Bottom Dock + Smart Cross-Links)
 * - Gates Schedule, Mapify, Booki, Budget & Checklist behind optional PIN / Password
 */
export function setActiveTab(tabKey, { preserveScroll = false, force = false } = {}) {
  const nextTab = VALID_APP_TABS.includes(tabKey) ? tabKey : 'dashboard';

  if (!force && isTabProtected(nextTab) && isAppCurrentlyLocked()) {
    const label = TAB_LABELS[nextTab] || nextTab;
    requireUnlock(
      () => setActiveTab(nextTab, { preserveScroll, force: true }),
      {
        title: `Unlock ${label}`,
        reason: `Enter your PIN or Password to open ${label} and access your protected NestVaca tabs.`
      }
    );
    return;
  }

  appStore.activeTab = nextTab;

  // 1. Toggle Tab Panels
  document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
    const isMatch = panel.dataset.tabPanel === nextTab;
    panel.classList.toggle('hidden', !isMatch);
  });

  // 2. Sync Active Glow on Desktop Tabs & Mobile Bottom Dock
  document.querySelectorAll('[data-app-tab]').forEach((btn) => {
    const isActive = btn.dataset.appTab === nextTab;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  // 3. Close Global Search Drawer/Popover & Collapse Top 7-Day Forecast When Leaving Dashboard
  closeGlobalSearch();
  if (nextTab !== 'dashboard') {
    setDashWeatherOpen(false);
  }

  // 4. Tab-Specific Post-Switch Layout Refresh
  if (nextTab === 'dashboard') {
    renderDashboard();
    requestAnimationFrame(() => {
      refreshMiniSpotlightLayout();
      refreshHeroLiveTickers({ force: true });
    });
  } else if (nextTab === 'schedule') {
    requestAnimationFrame(() => renderCarousel());
  } else if (nextTab === 'mapify') {
    syncMapifyScopeButtons();
    requestAnimationFrame(() => {
      invalidateMapifySize(true);
      setTimeout(() => invalidateMapifySize(true), 140);
    });
  }

  updateLockUiIndicators();

  if (!preserveScroll) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

/**
 * Inbound Deep-Link Handler from Parent NestKnot Shell
 * Supports jumping straight to a Trip, Tab, Day, Itinerary Stop, Booki Card, Budget Tab, or Checklist Filter
 */
export function handleNestKnotDeepLink(link = {}) {
  if (!link || typeof link !== 'object') return;

  closeModal();
  closeGlobalSearch();

  // 1. Switch to target trip if requested
  if (link.tripId && link.tripId !== appStore.activeTripId) {
    const exists = (appStore.trips || []).some((t) => t.id === link.tripId);
    if (exists) {
      switchToTrip(link.tripId, true);
    }
  }

  // 2. Focus target day if specified by dayId, isoDate, or dayIndex
  const days = appStore.state?.days || [];
  let resolvedDayIdx = -1;
  if (link.dayId) {
    resolvedDayIdx = days.findIndex((d) => d.id === link.dayId);
  }
  if (resolvedDayIdx < 0 && link.date) {
    const targetIso = String(link.date).slice(0, 10);
    resolvedDayIdx = days.findIndex((d) => String(d.isoDate || '').slice(0, 10) === targetIso);
  }
  if (resolvedDayIdx < 0 && Number.isInteger(Number(link.dayIndex)) && link.dayIndex >= 0 && link.dayIndex < days.length) {
    resolvedDayIdx = Number(link.dayIndex);
  }

  if (resolvedDayIdx >= 0) {
    appStore.showAllDays = false;
    syncMapifyScopeButtons();
    setActiveCarouselIndex(resolvedDayIdx);
  }

  // 3. Determine destination tab
  let targetTab = VALID_APP_TABS.includes(link.tab) ? link.tab : 'dashboard';
  if (!link.tab) {
    if (link.reservationId) targetTab = 'booki';
    else if (link.eventId) targetTab = 'schedule';
    else if (link.budgetTab || link.budgetSourceId) targetTab = 'budget';
    else if (link.checklistFilter) targetTab = 'checklist';
  }

  const executeNavigation = () => {
    const resolvedDayId = link.dayId || days[resolvedDayIdx >= 0 ? resolvedDayIdx : appStore.activeCarouselIndex]?.id || '';

    if (link.reservationId) {
      setBookiPanelExpanded(true);
      appStore.vaultTypeFilter = 'all';
      appStore.vaultStatusFilter = 'all';
      setActiveTab('booki', { force: true, preserveScroll: true });
      requestAnimationFrame(() => scrollToReservationCard(link.reservationId));
      return;
    }

    if (link.eventId && resolvedDayId) {
      if (targetTab === 'mapify') {
        setActiveTab('mapify', { force: true, preserveScroll: true });
        setTimeout(() => focusEventOnMap(resolvedDayId, link.eventId), 220);
      } else {
        setActiveTab('schedule', { force: true, preserveScroll: true });
        requestAnimationFrame(() => scrollToTimelineEvent(resolvedDayId, link.eventId));
      }
      return;
    }

    if (targetTab === 'budget') {
      if (['expenses', 'travelers', 'split'].includes(link.budgetTab)) {
        appStore.budgetActiveTab = link.budgetTab;
      }
      setActiveTab('budget', { force: true });
      if (link.budgetSourceType && link.budgetSourceId) {
        scrollToBudgetRow(link.budgetSourceType, link.budgetSourceId);
      } else {
        renderBudget();
      }
      return;
    }

    if (targetTab === 'checklist') {
      setChecklistPanelExpanded(true);
      if (['all', 'todo', 'done', 'priority'].includes(link.checklistFilter)) {
        appStore.checklistStatusFilter = link.checklistFilter;
      }
      setActiveTab('checklist', { force: true });
      renderChecklist();
      return;
    }

    setActiveTab(targetTab, { force: true });
  };

  if (isTabProtected(targetTab) && isAppCurrentlyLocked()) {
    const label = TAB_LABELS[targetTab] || targetTab;
    setActiveTab('dashboard', { force: true, preserveScroll: true });
    requireUnlock(executeNavigation, {
      title: `Unlock ${label}`,
      reason: `Enter your PIN or Password to open ${label} from NestKnot.`
    });
    return;
  }

  executeNavigation();
}

/**
 * Connect Cross-Module Callbacks (Keeps All Module Imports Strictly One-Way)
 */
registerPlannerHooks({
  renderAll,
  renderDashboard,
  renderItinerary,
  renderBudget,
  renderReservations,
  setActiveTab,
  handleNestKnotDeepLink,
  requireUnlock,
  updateLockUiIndicators,
  normalizeAppLock,
  updateBackdropForDay,
  syncLiveWeatherForActiveDay,
  prefetchAllDaysWeather,
  prefetchAllCardPhotos,
  checkAndCelebrateVacation,
  refreshExchangeRates,
  syncBudgetFromSources,
  scrollToTimelineEvent,
  scrollToReservationCard,
  scrollToBudgetRow,
  openCustomCategoriesModal,
  getReadinessStats,
  normalizeReservationItem,
  normalizeTripBookiAndNotes,
  normalizeBudgetState
});

registerWeatherHooks({
  onWeatherUpdated: () => {
    renderForecastStrip();
    renderCarousel();
    renderDashboard();
    if (!document.activeElement?.closest('#checklistHubCard')) {
      renderChecklist();
    }
  }
});

registerSpotlightHooks({
  renderItinerary,
  syncLiveWeatherForActiveDay,
  openDayModal,
  confirmDeleteDay,
  openEventModal
});

registerBudgetDetailHooks({
  openBudgetModal,
  openTravelerModal,
  openCurrencySettingsModal
});

registerDetailHooks({
  openDayModal,
  confirmDeleteDay,
  openEventModal,
  deleteEvent,
  moveEvent,
  handleDragReorderEvent,
  handleDragMoveToTimeSlot,
  handleDragMoveAcrossDays,
  duplicateEvent,
  openCopyToDayModal,
  toggleEventCompleted,
  toggleEventFixed,
  toggleEventTravelMode,
  handleAutoFitDay,
  openCustomCategoriesModal
});

registerMapifyHooks({
  focusTimelineEvent: scrollToTimelineEvent
});

/**
 * Prevent Accidental Pinch-Zoom on Mobile Browsers (Especially iOS Safari)
 */
function bindMobileViewportGuards() {
  const preventGesture = (e) => {
    e.preventDefault();
  };

  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });

  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}

/**
 * Bind Global UI Controls, Tab Navigation, Lock Button, Touch Swipe & Keyboard Shortcuts
 */
function bindGlobalEvents() {
  // NestVaca Header Brand Logo Happy-Jump & Sparkle Celebration
  document.getElementById('nestvacaBrandBtn')?.addEventListener('click', () => {
    triggerNestVacaLogoJump();
  });

  // Primary Navigation Tabs (Top Glass Bar + Mobile Bottom Dock)
  document.querySelectorAll('[data-app-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveTab(btn.dataset.appTab);
    });
  });

  // Quick Jump Buttons Inside Dashboard & Schedule Cards
  document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveTab(btn.dataset.jumpTab);
    });
  });

  // Optional PIN / Password Security Lock Button
  document.getElementById('appLockBtn')?.addEventListener('click', () => {
    openSecuritySettingsModal();
  });

  // Trips Switcher (Always Open so Locked Viewers Can Browse Different Trip Dashboards)
  document.getElementById('switchTripsBtn')?.addEventListener('click', openTripsModal);

  // Protected Top Bar & Dashboard Mutating / Export Controls
  document.getElementById('editHeroInlineBtn')?.addEventListener('click', () => {
    requireUnlock(() => openHeroModal('edit'), {
      title: 'Unlock to Edit Trip',
      reason: 'Enter your PIN or Password to edit trip details.'
    });
  });

  document.getElementById('addDayBtn')?.addEventListener('click', () => {
    requireUnlock(() => openDayModal(null), {
      title: 'Unlock to Add Day',
      reason: 'Enter your PIN or Password to add a new day to this trip.'
    });
  });

  document.querySelectorAll('[data-open-add-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      requireUnlock(() => openDayModal(null), {
        title: 'Unlock to Add Day',
        reason: 'Enter your PIN or Password to add a new day to this trip.'
      });
    });
  });

  document.getElementById('addNewTripBtn')?.addEventListener('click', () => {
    requireUnlock(() => openHeroModal('create'), {
      title: 'Unlock to Create Trip',
      reason: 'Enter your PIN or Password to create a new trip.'
    });
  });

  document.getElementById('savePdfBtn')?.addEventListener('click', () => {
    requireUnlock(() => openSavePdfFlow(), {
      title: 'Unlock to Export PDF',
      reason: 'Enter your PIN or Password to export the full trip PDF (includes bookings, budget & notes).'
    });
  });

  document.getElementById('resetPlannerBtn')?.addEventListener('click', () => {
    requireUnlock(() => confirmResetPlanner(), {
      title: 'Unlock to Reset Trip',
      reason: 'Enter your PIN or Password before resetting this trip.'
    });
  });

  document.getElementById('manageCategoriesBtn')?.addEventListener('click', () => {
    requireUnlock(() => openCustomCategoriesModal(null), {
      title: 'Unlock Categories',
      reason: 'Enter your PIN or Password to manage shared trip categories.'
    });
  });

  // Full 3D Spotlight Carousel Controls (Schedule Tab)
  document.getElementById('carouselPrevBtn')?.addEventListener('click', () => {
    setActiveCarouselIndex(appStore.activeCarouselIndex - 1);
  });
  document.getElementById('carouselNextBtn')?.addEventListener('click', () => {
    setActiveCarouselIndex(appStore.activeCarouselIndex + 1);
  });

  // Focused Day / All Days Scope Switchers (Schedule & Mapify Tabs Stay Synced)
  const applyDayScope = (showAll) => {
    appStore.showAllDays = Boolean(showAll);
    syncMapifyScopeButtons();
    renderItinerary();
    if (appStore.activeTab === 'mapify') {
      requestAnimationFrame(() => invalidateMapifySize(true));
    }
  };

  document.getElementById('viewSingleBtn')?.addEventListener('click', () => applyDayScope(false));
  document.getElementById('viewAllBtn')?.addEventListener('click', () => applyDayScope(true));
  document.querySelectorAll('[data-mapify-scope]').forEach((btn) => {
    btn.addEventListener('click', () => applyDayScope(btn.dataset.mapifyScope === 'all'));
  });

  // Booki Controls
  document.getElementById('toggleBookiBtn')?.addEventListener('click', () => {
    setBookiPanelExpanded(!appStore.bookiPanelExpanded);
  });

  document.getElementById('vaultStatusSummary')?.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('[data-vault-quick-status]') && !appStore.bookiPanelExpanded) {
        setBookiPanelExpanded(true);
      }
    },
    true
  );

  document.getElementById('addReservationBtn')?.addEventListener('click', () => {
    if (!appStore.bookiPanelExpanded) {
      setBookiPanelExpanded(true);
    }
    const preselectedType = appStore.vaultTypeFilter && appStore.vaultTypeFilter !== 'all'
      ? appStore.vaultTypeFilter
      : null;
    openReservationModal(null, preselectedType);
  });

  // Personal Trip Notes & Quick Reminders Hide/Show Toggle
  document.getElementById('toggleNotesBtn')?.addEventListener('click', () => {
    setNotesPanelExpanded(!appStore.notesPanelExpanded);
  });

  // Budget Financial Command Center Controls
  document.getElementById('budgetCurrencyPillBtn')?.addEventListener('click', openCurrencySettingsModal);
  document.getElementById('budgetCategoriesBtn')?.addEventListener('click', () => openCustomCategoriesModal(null));
  document.getElementById('budgetAddTravelerBtn')?.addEventListener('click', () => openTravelerModal(null, 'adult'));
  document.getElementById('addBudgetRowBtn')?.addEventListener('click', () => openBudgetModal(null));

  // Trip Readiness Hub (Checklist) Controls
  document.getElementById('toggleChecklistBtn')?.addEventListener('click', () => {
    setChecklistPanelExpanded(!appStore.checklistPanelExpanded);
  });

  document.getElementById('openChecklistTemplatesBtn')?.addEventListener('click', () => {
    if (!appStore.checklistPanelExpanded) {
      setChecklistPanelExpanded(true);
    }
    openChecklistTemplatesModal();
  });

  document.getElementById('addChecklistCategoryBtn')?.addEventListener('click', () => {
    if (!appStore.checklistPanelExpanded) {
      setChecklistPanelExpanded(true);
    }
    openChecklistCategoryModal(null);
  });

  // Top 7-Day Forecast Drawer "Hide" Button -> Completely Closes the Top Forecast Drawer
  document.getElementById('toggleWeatherForecastBtn')?.addEventListener('click', () => {
    setDashWeatherOpen(false);
  });

  // Copy Formatted Rich-Text Personal Notes as Clean Text
  document.getElementById('copyNotesBtn')?.addEventListener('click', () => {
    const plain = appStore.state.notesHtml
      ? extractPlainTextFromRichHtml(appStore.state.notesHtml)
      : String(appStore.state.notes || '').trim();
    if (!plain) return showToast('Notes are currently empty', 'error');
    copyTextToClipboard(plain, 'Trip notes copied!');
  });

  document.getElementById('modalCloseBtn')?.addEventListener('click', closeModal);
  document.getElementById('modalOverlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modalOverlay') closeModal();
  });

  // Keyboard Navigation (Escape to close modal/search/weather drawer, Left/Right for Day Carousel)
  window.addEventListener('keydown', (e) => {
    const modalOpen = !document.getElementById('modalOverlay').classList.contains('hidden');
    if (e.key === 'Escape') {
      if (modalOpen) return closeModal();
      closeGlobalSearch();
      setDashWeatherOpen(false);
      return;
    }
    const activeEl = document.activeElement;
    if (
      modalOpen ||
      activeEl?.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl?.tagName)
    ) {
      return;
    }
    if (appStore.activeTab === 'dashboard' || appStore.activeTab === 'schedule') {
      if (e.key === 'ArrowLeft') setActiveCarouselIndex(appStore.activeCarouselIndex - 1);
      if (e.key === 'ArrowRight') setActiveCarouselIndex(appStore.activeCarouselIndex + 1);
    }
  });

  // Directional Touch Swipe Support for Full 3D Carousel (Schedule Tab)
  const stage = document.getElementById('carouselStage');
  let touchStartX = 0;
  let touchStartY = 0;
  let isSingleTouch = false;

  stage?.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) {
        isSingleTouch = false;
        return;
      }
      isSingleTouch = true;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );

  stage?.addEventListener(
    'touchend',
    (e) => {
      if (!isSingleTouch || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      isSingleTouch = false;

      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        setActiveCarouselIndex(appStore.activeCarouselIndex + (dx < 0 ? 1 : -1));
      }
    },
    { passive: true }
  );

  stage?.addEventListener(
    'touchcancel',
    () => {
      isSingleTouch = false;
    },
    { passive: true }
  );

  // Recompute 3D Carousels, Live Hero Tickers & Mapify Viewport on Resize / Phone Rotation
  let resizeTimer = null;
  const handleViewportChange = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      renderCarousel();
      refreshMiniSpotlightLayout();
      refreshHeroLiveTickers({ force: true });
      if (appStore.activeTab === 'mapify') {
        invalidateMapifySize();
      }
    }, 90);
  };
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('orientationchange', handleViewportChange);

  // Re-check automatic Day/Night transition when returning to the tab
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshWeatherDayNightAuto();
    }
  });

  // Re-trigger automatic vacation fireworks when restoring from browser back/forward cache
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      checkAndCelebrateVacation({ resetTripGuard: true });
    }
  });
}

/**
 * Boot Application (Always Starts Locked on Dashboard When a PIN/Password Is Set)
 */
bindMobileViewportGuards();
renderStaticIcons();
updateLockUiIndicators();
setWeatherPanelExpanded(true);
setDashWeatherOpen(false);
setBookiPanelExpanded(appStore.bookiPanelExpanded);
setNotesPanelExpanded(appStore.notesPanelExpanded);
setChecklistPanelExpanded(appStore.checklistPanelExpanded);
syncMapifyScopeButtons();
updateDashboardClock();
setInterval(updateDashboardClock, 1000);
bindGlobalEvents();
initRichNotesEditor();
syncBudgetFromSources({ silent: true });
updateBackdropForDay(appStore.state.days[appStore.activeCarouselIndex] || appStore.state.days[0]);
setActiveTab('dashboard', { preserveScroll: true, force: true });
renderAll();
requestAnimationFrame(() => refreshHeroLiveTickers({ force: true }));
document.fonts?.ready?.then(() => refreshHeroLiveTickers({ force: true }));
checkAndCelebrateVacation();
prefetchAllDaysWeather();
refreshExchangeRates();
setInterval(refreshWeatherDayNightAuto, 60 * 1000);
setInterval(syncLiveWeatherForActiveDay, 20 * 60 * 1000);
prefetchAllCardPhotos();
refreshTripTravelRoutes();
notifyNestKnotReady();
initCloudSync().then(() => flushPendingNestKnotDeepLink());
