import {
  ICONS,
  appStore,
  plannerHooks,
  scheduleDashboardRefresh,
  uid,
  esc,
  getCategoryMeta,
  getStopMapUrl,
  getStopLocationLabel,
  inferIsoDateFromDay,
  isEmbeddedInNestKnot,
  requestNestKnotAction,
  showToast,
  openConfirmDeleteModal,
  scheduleCloudSave
} from './trip-planner.js';

import {
  TRAVELER_COLORS,
  TRAVELER_GROUPS,
  getDefaultTravelerAvatar,
  renderTravelerAvatarHtml,
  isSuggestBannerDismissed,
  dismissSuggestBanner,
  getAllCurrencies,
  getActiveTripCurrencies,
  getCurrencyMeta,
  getCurrencySymbol,
  formatMoney,
  getEffectiveExchangeRate,
  convertToHomeCurrency,
  formatMultiTripConversions,
  refreshExchangeRates,
  detectSuggestedTripCurrencies,
  inferBudgetCategory,
  findBudgetTargetForScheduleEvent,
  getTravelerCounts,
  syncTravelerCountsOnBudget,
  applyAdultEstShare,
  normalizeBudgetState,
  getItemFinalCost,
  getItemHomeTotals,
  getBudgetAnalytics,
  unlinkScheduleNestedEntry,
  syncBudgetRowBackToSource
} from './trip-budget-estimator.js';

/**
 * Callback Registry (Connected by main.js so detail views can trigger creator modals cleanly)
 */
export const budgetDetailHooks = {
  openBudgetModal: () => {},
  openTravelerModal: () => {},
  openCurrencySettingsModal: () => {}
};

export function registerBudgetDetailHooks(overrides = {}) {
  Object.assign(budgetDetailHooks, overrides);
}

function formatInputNumber(amount, currencyCode, budget) {
  const decimals = getCurrencyMeta(currencyCode, budget).decimals;
  const num = Math.max(0, Number(amount) || 0);
  return num.toFixed(decimals);
}

/**
 * ============================================================================
 * NESTKNOT 1-CLICK HANDOFFS (IMPORT FAMILY TRAVELERS + LOG TRIP TO MONEY)
 * ============================================================================
 */
function isPristineDefaultTraveler(trv) {
  if (!trv) return false;
  const defaultNames = new Set(['Traveler 1', 'Traveler 2', 'Adult 1', 'Adult 2', 'Baby']);
  if (!defaultNames.has(String(trv.name || '').trim())) return false;
  if (trv.address || trv.dietary || trv.loyalty || trv.notes || trv.docReady) return false;
  if (trv.estShare !== null && trv.estShare !== undefined && trv.estShare !== '') return false;
  return true;
}

function importNestKnotFamilyIntoTrip() {
  const budget = appStore.state?.budget;
  if (!budget) return;
  const family = Array.isArray(appStore.nestknotProfiles) ? appStore.nestknotProfiles : [];
  if (family.length === 0) {
    showToast('No NestKnot family profiles found to import', 'error');
    return;
  }

  if (!Array.isArray(budget.travelers)) budget.travelers = [];

  // Replace untouched default placeholders cleanly so real family members don't sit beside "Traveler 1"
  const allArePristineDefaults =
    budget.travelers.length > 0 && budget.travelers.every(isPristineDefaultTraveler);
  if (allArePristineDefaults) {
    budget.travelers = [];
  }

  const palette = Object.keys(TRAVELER_COLORS);
  const groupCounts = {
    adult: budget.travelers.filter((t) => t.group === 'adult').length,
    kid: budget.travelers.filter((t) => t.group === 'kid').length,
    infant: budget.travelers.filter((t) => t.group === 'infant').length
  };

  let added = 0;
  let updated = 0;

  family.forEach((fp) => {
    const cleanName = String(fp?.name || '').trim();
    if (!cleanName) return;
    const normName = cleanName.toLowerCase();

    const existing = budget.travelers.find(
      (t) =>
        (fp.nestknotProfileId && t.nestknotProfileId === fp.nestknotProfileId) ||
        String(t.name || '').trim().toLowerCase() === normName
    );

    if (existing) {
      let changed = false;
      if (fp.nestknotProfileId && !existing.nestknotProfileId) {
        existing.nestknotProfileId = fp.nestknotProfileId;
        changed = true;
      }
      if (fp.dietary && !existing.dietary) {
        existing.dietary = fp.dietary;
        changed = true;
      }
      if (changed) updated++;
      return;
    }

    const grp = TRAVELER_GROUPS[fp.group] ? fp.group : 'adult';
    const grpIdx = groupCounts[grp]++;
    const color = palette[budget.travelers.length % palette.length];

    budget.travelers.push({
      id: uid('trv'),
      nestknotProfileId: fp.nestknotProfileId || '',
      name: cleanName,
      group: grp,
      color,
      avatar: getDefaultTravelerAvatar(grp, grpIdx),
      address: '',
      estShare: null,
      dietary: String(fp.dietary || '').trim(),
      gearNeeds: String(fp.gearNeeds || '').trim(),
      loyalty: '',
      notes: String(fp.notes || '').trim(),
      docReady: false
    });
    added++;
  });

  if (added === 0 && updated === 0) {
    showToast('All NestKnot family members are already in this trip!');
    return;
  }

  syncTravelerCountsOnBudget(budget);
  renderBudget();
  scheduleCloudSave();
  showToast(
    added > 0
      ? `Imported ${added} family member${added === 1 ? '' : 's'} from NestKnot! 🏡`
      : `Updated ${updated} traveler profile${updated === 1 ? '' : 's'} from NestKnot!`
  );
}

function logActiveTripToNestKnotMoney(analytics) {
  const trip = appStore.state;
  if (!trip) return;

  const hasFinal = analytics.itemsWithFinalCount > 0 && analytics.finTotalHome > 0;
  const amount = hasFinal ? analytics.finTotalHome : analytics.estTotalHome;
  if (!amount || amount <= 0) {
    showToast('Add an estimated or final trip cost before logging to Money', 'error');
    return;
  }

  const days = Array.isArray(trip.days) ? trip.days : [];
  const firstDated = days
    .map((d) => d?.isoDate || inferIsoDateFromDay(d))
    .filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso))
    .sort()[0];

  const today = new Date();
  const todayISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const destinations = Array.from(
    new Set(days.map((d) => String(d?.location || '').trim()).filter(Boolean))
  );
  const noteParts = [
    `Logged from NestVaca (${hasFinal ? 'Final Spent' : 'Estimated Total'}${analytics.homeCur && analytics.homeCur !== 'USD' ? ` · ${analytics.homeCur}` : ''})`,
    destinations.length > 0 ? `Route: ${destinations.join(' → ')}` : '',
    trip.meta?.tripLength || ''
  ].filter(Boolean);

  requestNestKnotAction('log_trip_to_money', {
    tripId: trip.id,
    title: `Trip: ${trip.meta?.title || 'NestVaca Vacation'}`,
    amount: Math.round(amount * 100) / 100,
    date: firstDated || todayISO,
    notes: noteParts.join(' • ')
  });
}

/**
 * Two-Way Jump: Scroll & Pulse a Specific Budget Row OR Nested Schedule Breakdown Entry
 */
export function scrollToBudgetRow(sourceType, sourceId) {
  const budget = appStore.state?.budget;
  const items = budget?.items || [];

  let targetItem = null;
  let targetEntry = null;

  if (sourceType === 'schedule') {
    const match = findBudgetTargetForScheduleEvent(sourceId, budget);
    if (match) {
      targetItem = match.item;
      targetEntry = match.entry;
    }
  } else {
    targetItem = items.find((i) => i.sourceType === sourceType && i.sourceId === sourceId) || null;
  }

  if (!targetItem) return;

  if (appStore.activeTab !== 'budget') {
    plannerHooks.setActiveTab('budget', { preserveScroll: true });
  }

  const highlightId = targetEntry ? targetEntry.id : targetItem.id;
  appStore.budgetActiveTab = 'expenses';
  appStore.budgetSourceFilter = 'all';
  appStore.expandedBudgetIds.add(targetItem.id);
  appStore.justHighlightedBudgetId = highlightId;
  renderBudget();

  requestAnimationFrame(() => {
    const el = targetEntry
      ? document.querySelector(`[data-budget-entry-id="${targetEntry.id}"]`) || document.querySelector(`[data-budget-row-id="${targetItem.id}"]`)
      : document.querySelector(`[data-budget-row-id="${targetItem.id}"]`);

    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('sync-jump-pulse');
      void el.offsetWidth;
      el.classList.add('sync-jump-pulse');
    }
    setTimeout(() => {
      if (appStore.justHighlightedBudgetId === highlightId) {
        appStore.justHighlightedBudgetId = null;
      }
    }, 1500);
  });
}

export function setBudgetActiveTab(tabKey) {
  if (!['expenses', 'travelers', 'split'].includes(tabKey)) return;
  appStore.budgetActiveTab = tabKey;
  renderBudget();
}

export function setBudgetSourceFilter(filterKey) {
  if (!['all', 'manual', 'booki', 'schedule'].includes(filterKey)) return;
  appStore.budgetSourceFilter = filterKey;
  renderBudget();
}

/**
 * Sync All Adult Est. Share Inputs & Badges In-Place (Never Interrupts Active Typing)
 */
function syncTravelerEstShareInputsInPlace(analytics, activeTravelerId = null) {
  const budget = appStore.state?.budget;
  if (!budget || !analytics) return;

  const homeCur = analytics.homeCur || 'USD';
  const splitById = new Map((analytics.travelerSplits || []).map((s) => [s.traveler.id, s]));

  document.querySelectorAll('[data-trv-est-share]').forEach((inp) => {
    const trvId = inp.dataset.trvEstShare;
    const split = splitById.get(trvId);
    if (!split) return;

    const isCustom = split.shareSource === 'custom';
    const isRemaining = split.shareSource === 'remaining';
    const displayNum = formatInputNumber(split.totalShare, homeCur, budget);

    if (trvId !== activeTravelerId) {
      inp.value = isCustom ? String(split.customEstShare) : '';
    }
    inp.placeholder = displayNum;

    inp.className = `w-full rounded-xl border bg-black/45 pl-6 pr-2 py-1 text-xs font-bold text-right focus:outline-none focus:ring-2 tabular-nums transition-all ${
      isCustom
        ? 'border-sky-400/55 text-sky-100 placeholder:text-white/30 focus:ring-sky-400/50'
        : isRemaining
          ? 'border-emerald-400/45 text-emerald-100 placeholder:text-emerald-200/95 focus:ring-emerald-400/45'
          : 'border-white/15 text-sky-100 placeholder:text-sky-200/70 focus:ring-sky-400/45'
    }`;

    const badgeEl = document.querySelector(`[data-trv-share-badge="${trvId}"]`);
    if (badgeEl) {
      if (isCustom) {
        badgeEl.className = 'px-1.5 py-0.2 rounded-full bg-sky-500/20 border border-sky-400/40 text-[9px] font-bold text-sky-200';
        badgeEl.textContent = 'Custom';
      } else if (isRemaining) {
        badgeEl.className = 'px-1.5 py-0.2 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-bold text-emerald-200';
        badgeEl.textContent = 'Auto Bal.';
      } else {
        badgeEl.className = 'px-1.5 py-0.2 rounded-full bg-white/8 border border-white/12 text-[9px] font-semibold text-white/50';
        badgeEl.textContent = 'Auto';
      }
    }

    const resetBtn = document.querySelector(`[data-reset-trv-share="${trvId}"]`);
    if (resetBtn) {
      resetBtn.classList.toggle('hidden', !isCustom);
    }
  });

  const overNoteEl = document.getElementById('travelersShareNotice');
  if (overNoteEl) {
    if (analytics.customShareOverByHome > 0.01) {
      overNoteEl.classList.remove('hidden');
      overNoteEl.innerHTML = `Custom shares exceed trip total by <strong class="text-rose-200">${esc(formatMoney(analytics.customShareOverByHome, homeCur))}</strong>`;
    } else if (analytics.hasCustomRebalance) {
      overNoteEl.classList.remove('hidden');
      overNoteEl.innerHTML = `Remaining <strong class="text-emerald-200">${esc(formatMoney(analytics.remainingPoolHome, homeCur))}</strong> auto-balanced across other adult(s)`;
    } else {
      overNoteEl.classList.add('hidden');
      overNoteEl.innerHTML = '';
    }
  }
}

/**
 * ============================================================================
 * LIVE TOTALS, BLENDED PROJECTION & HERO / DASHBOARD BUDGET PILL UPDATER
 * ============================================================================
 */
export function updateRowDiffBadge(row) {
  const badgeEl = document.querySelector(`[data-diff-badge="${row.id}"]`);
  if (!badgeEl) return;
  const budget = appStore.state.budget;
  const { estHome, finHome, homeCur } = getItemHomeTotals(row, budget);
  if (finHome === null) {
    badgeEl.innerHTML = '';
    return;
  }
  badgeEl.classList.remove('hidden');
  const diff = finHome - estHome;
  if (Math.abs(diff) < 0.01) {
    badgeEl.innerHTML = `<span class="text-[10px] font-semibold text-sky-300">Exact match</span>`;
  } else if (diff < 0) {
    badgeEl.innerHTML = `<span class="text-[10px] font-semibold text-emerald-300">−${esc(formatMoney(Math.abs(diff), homeCur))} saved</span>`;
  } else {
    badgeEl.innerHTML = `<span class="text-[10px] font-semibold text-rose-300">+${esc(formatMoney(diff, homeCur))} over</span>`;
  }
}

export function updateBudgetTotals(animateFinal = false) {
  const analytics = getBudgetAnalytics(appStore.state);
  const budget = appStore.state.budget;
  const {
    homeCur,
    tripCurrencies,
    estTotalHome,
    finTotalHome,
    projectedTotalHome,
    hasBlendedProjection,
    perPersonAvgHome,
    perDayHome,
    dayCount,
    itemsWithFinalCount
  } = analytics;

  const fmtEst = formatMoney(estTotalHome, homeCur);
  const fmtFin = formatMoney(finTotalHome, homeCur);

  const heroBudgetEl = document.getElementById('heroBudgetMini');
  const heroFinalEl = document.getElementById('heroFinalMini');
  if (heroBudgetEl) {
    heroBudgetEl.innerHTML = `${esc(fmtEst)} <span class="text-[11px] font-medium text-white/60">est.</span>`;
  }
  if (heroFinalEl) {
    heroFinalEl.innerHTML = `${esc(fmtFin)} <span class="text-[11px] font-medium text-sky-300/80">final</span>`;
  }

  const kpiEstEl = document.getElementById('kpiEstTotal');
  const kpiFinEl = document.getElementById('kpiFinTotal');
  const kpiDiffEl = document.getElementById('kpiBudgetDiff');
  const kpiTripEstEl = document.getElementById('kpiTripEstConv');
  const kpiTripFinEl = document.getElementById('kpiTripFinConv');
  const kpiPerPersonEl = document.getElementById('kpiPerPersonVal');
  const kpiPerDayEl = document.getElementById('kpiPerDayVal');
  const kpiProjNoteEl = document.getElementById('kpiProjectedNote');

  if (kpiEstEl) kpiEstEl.textContent = fmtEst;
  if (kpiFinEl) {
    kpiFinEl.textContent = fmtFin;
    if (animateFinal) {
      kpiFinEl.classList.remove('animate-budgetPop');
      void kpiFinEl.offsetWidth;
      kpiFinEl.classList.add('animate-budgetPop');
    }
  }

  if (kpiPerPersonEl) {
    kpiPerPersonEl.textContent = formatMoney(perPersonAvgHome, homeCur, { compact: true });
  }
  if (kpiPerDayEl) {
    kpiPerDayEl.textContent = `${formatMoney(perDayHome, homeCur, { compact: true })} / day`;
  }
  if (kpiProjNoteEl) {
    kpiProjNoteEl.textContent = hasBlendedProjection
      ? `Proj. ${formatMoney(projectedTotalHome, homeCur, { compact: true })}`
      : `${dayCount} day${dayCount === 1 ? '' : 's'}`;
  }

  if (tripCurrencies.length > 0) {
    const estConv = formatMultiTripConversions(estTotalHome, tripCurrencies, budget, { compact: tripCurrencies.length > 1, maxShown: 3 });
    const finConv = formatMultiTripConversions(finTotalHome, tripCurrencies, budget, { compact: true, maxShown: 2 });
    if (kpiTripEstEl && estConv) kpiTripEstEl.textContent = estConv;
    if (kpiTripFinEl && finConv) kpiTripFinEl.textContent = finConv;
  }

  if (kpiDiffEl) {
    if (itemsWithFinalCount === 0) {
      kpiDiffEl.className = 'text-[11px] text-white/50 truncate';
      kpiDiffEl.textContent = 'Enter final costs to compare';
    } else {
      const diff = finTotalHome - estTotalHome;
      const absFmt = formatMoney(Math.abs(diff), homeCur);
      if (Math.abs(diff) < 0.01) {
        kpiDiffEl.className = 'text-[11px] font-semibold text-sky-300 truncate';
        kpiDiffEl.textContent = 'Right on estimated budget';
      } else if (diff < 0) {
        kpiDiffEl.className = 'text-[11px] font-semibold text-emerald-300 truncate';
        kpiDiffEl.textContent = `${absFmt} under estimate`;
      } else {
        kpiDiffEl.className = 'text-[11px] font-semibold text-rose-300 truncate';
        kpiDiffEl.textContent = `${absFmt} over estimate`;
      }
    }
  }

  syncTravelerEstShareInputsInPlace(analytics);
  renderSplitAndFxTab(analytics);
  scheduleDashboardRefresh();
}

/**
 * ============================================================================
 * FINANCIAL COMMAND CENTER RENDERERS (KPIs · Category Bar · 3 Tabs)
 * ============================================================================
 */
function renderAutoSuggestBanner(budget) {
  const banner = document.getElementById('budgetAutoSuggestBanner');
  if (!banner) return;

  const tripId = appStore.state?.id || '';
  if (isSuggestBannerDismissed(tripId)) {
    banner.classList.add('hidden');
    return;
  }

  const suggestions = detectSuggestedTripCurrencies(appStore.state);
  if (suggestions.length === 0) {
    banner.classList.add('hidden');
    return;
  }

  const countryList = suggestions.map((s) => s.label).join(' & ');
  const codeList = suggestions.map((s) => s.code).join(', ');
  banner.classList.remove('hidden');
  banner.innerHTML = `
    <div class="rounded-2xl bg-gradient-to-r from-sky-500/18 via-indigo-500/14 to-orange-500/16 border border-sky-400/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 animate-slideDown">
      <div class="flex items-center gap-2.5 text-xs text-white/90 min-w-0">
        <span class="text-sky-300 shrink-0">${ICONS.currency}</span>
        <span>Traveling to <strong class="text-sky-200">${esc(countryList)}</strong>? Enable live <strong class="text-white">${esc(codeList)}</strong> conversion for this trip.</span>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <button type="button" id="applySuggestCurBtn" class="px-3 py-1 rounded-xl bg-sky-500/30 hover:bg-sky-500/45 border border-sky-300/50 text-xs font-semibold text-white transition-all cursor-pointer">
          Enable ${esc(codeList)}
        </button>
        <button type="button" id="dismissSuggestCurBtn" class="p-1 rounded-lg text-white/50 hover:text-white cursor-pointer" title="Dismiss">${ICONS.close}</button>
      </div>
    </div>
  `;

  document.getElementById('applySuggestCurBtn')?.addEventListener('click', () => {
    const existing = getActiveTripCurrencies(budget);
    const next = [...existing];
    suggestions.forEach((s) => {
      if (!next.includes(s.code)) next.push(s.code);
    });
    budget.tripCurrencies = next;
    budget.tripCurrency = next[0] || '';
    renderBudget();
    refreshExchangeRates(true);
    scheduleCloudSave();
    showToast(`Added trip currenc${suggestions.length > 1 ? 'ies' : 'y'}: ${codeList}`);
  });

  document.getElementById('dismissSuggestCurBtn')?.addEventListener('click', () => {
    dismissSuggestBanner(tripId);
    banner.classList.add('hidden');
  });
}

function renderKpiStrip(analytics) {
  const grid = document.getElementById('budgetKpiGrid');
  if (!grid) return;

  const budget = appStore.state.budget;
  const {
    homeCur,
    tripCurrencies,
    estTotalHome,
    finTotalHome,
    projectedTotalHome,
    hasBlendedProjection,
    itemsWithFinalCount,
    perDayHome,
    perPersonAvgHome,
    dayCount,
    payingAdultCount
  } = analytics;

  const pctSpent = estTotalHome > 0 && itemsWithFinalCount > 0
    ? Math.min(100, Math.round((finTotalHome / estTotalHome) * 100))
    : 0;
  const isOver = itemsWithFinalCount > 0 && estTotalHome > 0 && finTotalHome > estTotalHome;

  const estConvText = formatMultiTripConversions(estTotalHome, tripCurrencies, budget, { compact: tripCurrencies.length > 1, maxShown: 3 });
  const finConvText = formatMultiTripConversions(finTotalHome, tripCurrencies, budget, { compact: true, maxShown: 2 });
  const adultBadgeText = `${payingAdultCount} Adult${payingAdultCount === 1 ? '' : 's'}`;

  let fxTitleText = `${homeCur} Only`;
  let fxSubText = 'Add 1 or more trip currencies';
  let fxStatusBadge = 'Set ↗';

  if (tripCurrencies.length === 1) {
    const c = tripCurrencies[0];
    const fxInfo = getEffectiveExchangeRate(homeCur, c, budget);
    fxTitleText = `${homeCur} → ${c}`;
    fxSubText = `1 ${homeCur} = ${fxInfo.rate >= 10 ? fxInfo.rate.toFixed(1) : fxInfo.rate.toFixed(3)} ${c}`;
    fxStatusBadge = fxInfo.isManual ? 'Custom' : fxInfo.isLive ? 'Live' : 'Est.';
  } else if (tripCurrencies.length > 1) {
    const shownCodes = tripCurrencies.slice(0, 3).join(' · ');
    fxTitleText = `${homeCur} → ${shownCodes}${tripCurrencies.length > 3 ? ` +${tripCurrencies.length - 3}` : ''}`;
    fxSubText = tripCurrencies.slice(0, 2).map((c) => {
      const fxInfo = getEffectiveExchangeRate(homeCur, c, budget);
      return `${fxInfo.rate >= 10 ? fxInfo.rate.toFixed(0) : fxInfo.rate.toFixed(2)} ${c}`;
    }).join(' · ');
    const anyManual = tripCurrencies.some((c) => getEffectiveExchangeRate(homeCur, c, budget).isManual);
    fxStatusBadge = anyManual ? `${tripCurrencies.length} FX · Mix` : `${tripCurrencies.length} Live`;
  }

  grid.innerHTML = `
    <!-- KPI 1: Estimated Budget -->
    <div class="budget-kpi-card rounded-2xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/10 hover:border-orange-400/35 p-3.5 sm:p-4 transition-all duration-300">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-orange-300">Estimated Total</span>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/35 border border-white/12 text-white/75">${esc(homeCur)}</span>
      </div>
      <div id="kpiEstTotal" class="text-xl sm:text-2xl font-bold text-white tracking-tight tabular-nums mt-1.5">
        ${esc(formatMoney(estTotalHome, homeCur))}
      </div>
      <div class="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-white/55">
        <span id="kpiTripEstConv" class="truncate tabular-nums ${estConvText ? 'text-sky-200/85 font-medium' : ''}" title="${esc(estConvText)}">
          ${estConvText ? esc(estConvText) : `${budget.items.filter((i) => !i.isExcluded).length} active items`}
        </span>
        ${budget.foreignFeePct > 0 && tripCurrencies.length > 0 ? `<span class="text-[10px] text-amber-300/90 shrink-0">+${budget.foreignFeePct}% FX</span>` : ''}
      </div>
    </div>

    <!-- KPI 2: Final Spent & Variance -->
    <div class="budget-kpi-card rounded-2xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/10 hover:border-sky-400/35 p-3.5 sm:p-4 transition-all duration-300">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-sky-300">Final Spent</span>
        <span class="text-[10px] font-bold tabular-nums ${isOver ? 'text-rose-300' : 'text-emerald-300'}">${itemsWithFinalCount > 0 ? `${pctSpent}%` : '—'}</span>
      </div>
      <div id="kpiFinTotal" class="text-xl sm:text-2xl font-bold bg-gradient-to-r from-orange-300 via-white to-sky-300 bg-clip-text text-transparent tracking-tight tabular-nums mt-1.5">
        ${esc(formatMoney(finTotalHome, homeCur))}
      </div>
      <div class="mt-2 space-y-1">
        <div class="h-1.5 w-full rounded-full bg-black/50 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-500 ${isOver ? 'bg-gradient-to-r from-orange-400 to-rose-500' : 'bg-gradient-to-r from-emerald-400 to-sky-400'}" style="width: ${pctSpent}%;"></div>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span id="kpiBudgetDiff" class="text-[11px] text-white/50 truncate">Enter final costs to compare</span>
          ${finConvText ? `<span id="kpiTripFinConv" class="text-[10px] text-sky-200/80 tabular-nums truncate max-w-[140px]" title="${esc(finConvText)}">${esc(finConvText)}</span>` : ''}
        </div>
      </div>
    </div>

    <!-- KPI 3: Live Blended Projection · Per Adult & Per Day -->
    <div
      title="Uses Final spent + remaining Estimated costs (${esc(formatMoney(projectedTotalHome, homeCur))}) divided by Adults only (Kids & Infants excluded)"
      class="budget-kpi-card rounded-2xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/10 hover:border-emerald-400/35 p-3.5 sm:p-4 transition-all duration-300"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Per Person / Day</span>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">${esc(adultBadgeText)}</span>
      </div>
      <div class="flex items-baseline gap-2 mt-1.5">
        <span id="kpiPerPersonVal" class="text-xl sm:text-2xl font-bold text-white tracking-tight tabular-nums">${esc(formatMoney(perPersonAvgHome, homeCur, { compact: true }))}</span>
        <span class="text-[11px] text-white/50">/ adult</span>
      </div>
      <div class="mt-1.5 flex items-center justify-between text-[11px] text-white/60 tabular-nums">
        <span id="kpiPerDayVal">${esc(formatMoney(perDayHome, homeCur, { compact: true }))} / day</span>
        <span id="kpiProjectedNote" class="${hasBlendedProjection ? 'text-sky-300/90 font-medium' : ''}">
          ${hasBlendedProjection ? `Proj. ${esc(formatMoney(projectedTotalHome, homeCur, { compact: true }))}` : `${dayCount} day${dayCount === 1 ? '' : 's'}`}
        </span>
      </div>
    </div>

    <!-- KPI 4: Multi-Country Currency & FX Settings Card -->
    <button
      type="button"
      data-open-currency-settings="1"
      class="budget-kpi-card text-left rounded-2xl bg-gradient-to-br from-sky-500/12 via-white/[0.04] to-indigo-500/14 hover:from-sky-500/20 hover:to-indigo-500/22 border border-sky-400/25 hover:border-sky-300/50 p-3.5 sm:p-4 transition-all duration-300 cursor-pointer group/fx"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-sky-200">Currency &amp; FX</span>
        <span class="text-sky-300 group-hover/fx:rotate-180 transition-transform duration-500">${ICONS.currency}</span>
      </div>
      <div class="text-base sm:text-lg font-bold text-white tracking-tight mt-1.5 truncate">
        ${esc(fxTitleText)}
      </div>
      <div class="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-white/65 tabular-nums">
        <span class="truncate">${esc(fxSubText)}</span>
        <span class="text-[10px] font-semibold text-sky-300 shrink-0">${esc(fxStatusBadge)}</span>
      </div>
    </button>
  `;

  grid.querySelector('[data-open-currency-settings]')?.addEventListener('click', () => {
    budgetDetailHooks.openCurrencySettingsModal();
  });
}

function renderCategorySpendBar(analytics) {
  const wrap = document.getElementById('budgetCategoryBarWrap');
  if (!wrap) return;

  const { categoryBreakdown, homeCur } = analytics;
  if (!categoryBreakdown || categoryBreakdown.length === 0) {
    wrap.classList.add('hidden');
    return;
  }

  wrap.classList.remove('hidden');

  const segmentsHtml = categoryBreakdown.map((c, idx) => `
    <div
      title="${esc(c.meta.label)}: ${esc(formatMoney(c.activeBasis, homeCur))} (${c.pct}%)"
      class="budget-cat-segment h-full transition-all duration-500"
      style="width: ${c.pct}%; background-color: ${c.meta.hex || '#38bdf8'}; animation-delay: ${idx * 45}ms;"
    ></div>
  `).join('');

  const legendHtml = categoryBreakdown.slice(0, 7).map((c) => `
    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 border border-white/10 text-[11px] text-white/80 tabular-nums">
      <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${c.meta.hex || '#38bdf8'};"></span>
      <span class="truncate max-w-[115px]">${esc(c.meta.shortLabel || c.meta.label)}</span>
      <span class="font-bold text-white">${c.pct}%</span>
    </span>
  `).join('');

  wrap.innerHTML = `
    <div class="rounded-2xl bg-black/30 border border-white/10 p-3.5 space-y-2.5">
      <div class="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-white/50">
        <span>Category Spending Mix</span>
        <span>${categoryBreakdown.length} active categor${categoryBreakdown.length === 1 ? 'y' : 'ies'}</span>
      </div>
      <div class="h-2.5 w-full rounded-full bg-white/10 overflow-hidden flex gap-[2px] p-[1px]">
        ${segmentsHtml}
      </div>
      <div class="flex flex-wrap items-center gap-1.5">${legendHtml}</div>
    </div>
  `;
}

function renderBudgetTabChrome(analytics) {
  const tabBar = document.getElementById('budgetTabBar');
  const activeTab = appStore.budgetActiveTab || 'expenses';
  const budget = appStore.state.budget;
  const { homeCur, tripCurrencies } = analytics;

  const splitBadge = tripCurrencies.length > 1
    ? `${tripCurrencies.length} FX`
    : tripCurrencies.length === 1
      ? `${homeCur}↔${tripCurrencies[0]}`
      : String(analytics.travelerCount);

  const tabs = [
    { key: 'expenses', label: 'Expenses', badge: String(budget.items.length) },
    { key: 'travelers', label: 'Travelers', badge: String(budget.travelers.length) },
    { key: 'split', label: 'Split & FX', badge: splitBadge }
  ];

  if (tabBar) {
    tabBar.innerHTML = tabs.map((t) => {
      const active = t.key === activeTab;
      return `
        <button
          type="button"
          data-budget-tab="${t.key}"
          class="budget-tab-btn inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3.5 py-2 sm:py-1.5 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-semibold transition-all duration-200 cursor-pointer min-w-0 ${
            active
              ? 'bg-gradient-to-r from-orange-500/85 to-sky-500/85 text-white shadow-md border border-white/25'
              : 'bg-white/[0.06] sm:bg-transparent text-white/70 hover:text-white hover:bg-white/12 border border-white/10 sm:border-transparent'
          }"
        >
          <span class="truncate">${esc(t.label)}</span>
          <span class="px-1.5 py-0.2 rounded-full text-[9px] sm:text-[10px] font-bold tabular-nums shrink-0 ${active ? 'bg-black/25 text-white' : 'bg-white/10 text-white/70'}">${esc(t.badge)}</span>
        </button>
      `;
    }).join('');

    tabBar.querySelectorAll('[data-budget-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setBudgetActiveTab(btn.dataset.budgetTab));
    });
  }

  document.getElementById('budgetTabExpenses')?.classList.toggle('hidden', activeTab !== 'expenses');
  document.getElementById('budgetTabTravelers')?.classList.toggle('hidden', activeTab !== 'travelers');
  document.getElementById('budgetTabSplit')?.classList.toggle('hidden', activeTab !== 'split');
}

/**
 * TAB 1: EXPENSES (Separate Split [All Adults / Individual Adult] + For [Any Traveler] + Nested Schedule Stops + Log to NestKnot Money)
 */
function renderExpensesTab(analytics) {
  const state = appStore.state;
  const budget = state.budget;
  const homeCur = budget.homeCurrency || 'USD';
  const allCurrencies = getAllCurrencies(budget);
  const activeTripCurs = getActiveTripCurrencies(budget);
  const travelers = Array.isArray(budget.travelers) ? budget.travelers : [];
  const adultTravelers = travelers.filter((t) => t.group === 'adult');
  const splitPool = adultTravelers.length > 0 ? adultTravelers : travelers;
  const travelerById = new Map(travelers.map((t) => [t.id, t]));

  const filterBar = document.getElementById('budgetSourceFilters');
  const rContainer = document.getElementById('budgetRowsContainer');
  if (!rContainer) return;

  const hasNestedSchedule = (it) =>
    Array.isArray(it?.finalEntries) && it.finalEntries.some((e) => e.sourceType === 'schedule');

  const manualCount = budget.items.filter((i) => !i.sourceType || i.sourceType === 'manual').length;
  const bookiCount = budget.items.filter((i) => i.sourceType === 'booki').length;
  const scheduleCount = budget.items.filter((i) => i.sourceType === 'schedule' || hasNestedSchedule(i)).length;

  if (filterBar) {
    const activeFilter = appStore.budgetSourceFilter || 'all';
    const pills = [
      { key: 'all', label: 'All Costs', count: budget.items.length },
      { key: 'manual', label: 'Manual', count: manualCount },
      { key: 'booki', label: 'Booki', count: bookiCount },
      { key: 'schedule', label: 'Schedule', count: scheduleCount }
    ];

    const hasLoggableTotal = (analytics.itemsWithFinalCount > 0 && analytics.finTotalHome > 0) || analytics.estTotalHome > 0;
    const logBasisLabel = analytics.itemsWithFinalCount > 0 && analytics.finTotalHome > 0
      ? `Final ${formatMoney(analytics.finTotalHome, homeCur, { compact: true })}`
      : `Est. ${formatMoney(analytics.estTotalHome, homeCur, { compact: true })}`;

    const logToMoneyBtnHtml = isEmbeddedInNestKnot() && hasLoggableTotal ? `
      <button
        type="button"
        id="budgetLogToNestKnotMoneyBtn"
        title="Log ${esc(logBasisLabel)} to NestKnot Money under Entertainment & Travel (updates existing entry if already logged)"
        class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full border border-emerald-400/45 bg-emerald-500/18 hover:bg-emerald-500/32 text-[11px] font-bold text-emerald-100 transition-all cursor-pointer"
      >
        <span>💰</span>
        <span>Log to Money</span>
      </button>
    ` : '';

    filterBar.innerHTML = pills.map((p) => {
      const active = activeFilter === p.key;
      return `
        <button
          type="button"
          data-budget-source-filter="${p.key}"
          class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
            active
              ? 'bg-white/20 border-white/40 text-white shadow-sm'
              : 'bg-black/30 border-white/10 text-white/60 hover:bg-white/10 hover:text-white'
          }"
        >
          <span>${esc(p.label)}</span>
          <span class="text-[10px] opacity-80 tabular-nums">${p.count}</span>
        </button>
      `;
    }).join('') + logToMoneyBtnHtml;

    filterBar.querySelectorAll('[data-budget-source-filter]').forEach((btn) => {
      btn.addEventListener('click', () => setBudgetSourceFilter(btn.dataset.budgetSourceFilter));
    });

    document.getElementById('budgetLogToNestKnotMoneyBtn')?.addEventListener('click', () => {
      plannerHooks.requireUnlock(() => {
        logActiveTripToNestKnotMoney(getBudgetAnalytics(appStore.state));
      }, {
        title: 'Unlock to Log to Money',
        reason: 'Enter your PIN or Password before posting this trip total to NestKnot Money.'
      });
    });
  }

  const activeFilter = appStore.budgetSourceFilter || 'all';
  const visibleItems = budget.items.filter((item) => {
    if (activeFilter === 'all') return true;
    const src = item.sourceType || 'manual';
    if (activeFilter === 'schedule') return src === 'schedule' || hasNestedSchedule(item);
    return src === activeFilter;
  });

  if (visibleItems.length === 0) {
    rContainer.innerHTML = `
      <div class="rounded-2xl border border-dashed border-white/15 bg-black/25 p-7 text-center space-y-2.5">
        <p class="text-xs sm:text-sm text-white/65">
          ${activeFilter === 'booki'
            ? 'No Booki bookings synced yet. Open any booking in Booki and enable "Sync to Budget" with a cost.'
            : activeFilter === 'schedule'
              ? 'No Day Schedule stops synced yet. Add a cost to any itinerary stop and enable "Sync Stop Cost to Budget".'
              : 'No expenses yet. Click "+ Add Cost" above to start tracking your budget.'}
        </p>
        ${activeFilter !== 'all' ? `
          <button type="button" id="resetBudgetFilterBtn" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/22 border border-white/15 text-white cursor-pointer">
            Show All Expenses
          </button>
        ` : ''}
      </div>
    `;
    document.getElementById('resetBudgetFilterBtn')?.addEventListener('click', () => setBudgetSourceFilter('all'));
    return;
  }

  const priorityCodes = [homeCur, ...activeTripCurs].filter((c, i, a) => allCurrencies[c] && a.indexOf(c) === i);
  const prioritySet = new Set(priorityCodes);
  const orderedCurrencyList = [
    ...priorityCodes.map((c) => allCurrencies[c]),
    ...Object.values(allCurrencies).filter((c) => !prioritySet.has(c.code))
  ];

  rContainer.innerHTML = visibleItems.map((item) => {
    const catKey = inferBudgetCategory(item);
    const catMeta = getCategoryMeta(catKey);
    const entries = Array.isArray(item.finalEntries) ? item.finalEntries : [];
    const nestedSchedCount = entries.filter((e) => e.sourceType === 'schedule').length;
    const itemCur = item.currency || homeCur;
    const isForeign = itemCur !== homeCur;
    const estVal = Number(item.estimated) || 0;
    const finVal = getItemFinalCost(item, budget);
    const hasFinal = finVal !== null;
    const { estHome, finHome } = getItemHomeTotals(item, budget);
    const isExpanded = appStore.expandedBudgetIds.has(item.id);
    const diffHome = finHome !== null ? finHome - estHome : null;
    const pctUsed = estHome > 0 && finHome !== null ? Math.min(100, Math.round((finHome / estHome) * 100)) : 0;
    const isOver = finHome !== null && estHome > 0 && finHome > estHome;
    const isSynced = item.sourceType === 'booki' || item.sourceType === 'schedule';

    const diffBadge = finHome !== null
      ? Math.abs(diffHome) < 0.01
        ? `<span class="text-[10px] font-semibold text-sky-300">Exact match</span>`
        : diffHome < 0
          ? `<span class="text-[10px] font-semibold text-emerald-300">−${esc(formatMoney(Math.abs(diffHome), homeCur))} saved</span>`
          : `<span class="text-[10px] font-semibold text-rose-300">+${esc(formatMoney(diffHome, homeCur))} over</span>`
      : '';

    const sourceBadgeHtml = isSynced ? `
      <button
        type="button"
        data-jump-source-type="${esc(item.sourceType)}"
        data-jump-source-id="${esc(item.sourceId)}"
        data-jump-source-day="${esc(item.sourceDayId || '')}"
        title="Synced from ${item.sourceType === 'booki' ? 'Booki' : 'Day Schedule'} · Click to jump to source"
        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer shrink-0 ${
          item.isExcluded
            ? 'bg-rose-500/15 border-rose-400/35 text-rose-200 line-through'
            : item.sourceType === 'booki'
              ? 'bg-orange-500/18 hover:bg-orange-500/30 border-orange-400/40 text-orange-200'
              : 'bg-sky-500/18 hover:bg-sky-500/30 border-sky-400/40 text-sky-200'
        }"
      >
        <span>${ICONS.syncLink}</span>
        <span>${esc(item.sourceBadge || (item.sourceType === 'booki' ? 'Booki' : 'Schedule'))}</span>
      </button>
    ` : (nestedSchedCount > 0 ? `
      <button
        type="button"
        data-toggle-breakdown="${esc(item.id)}"
        title="Includes ${nestedSchedCount} synced Day Schedule stop${nestedSchedCount === 1 ? '' : 's'} in Final Details"
        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 hover:bg-sky-500/28 border border-sky-400/35 text-sky-200 transition-all cursor-pointer shrink-0"
      >
        <span>${ICONS.syncLink}</span>
        <span>${nestedSchedCount} Stop${nestedSchedCount === 1 ? '' : 's'} Synced</span>
      </button>
    ` : '');

    const currencySelectOptions = orderedCurrencyList
      .map((c) => `<option value="${esc(c.code)}" class="bg-slate-900" ${c.code === itemCur ? 'selected' : ''}>${esc(c.code)} (${esc(c.symbol.trim())})</option>`)
      .join('');

    const splitChipsHtml = splitPool.length > 0 ? `
      <div class="flex flex-wrap items-center gap-1.5" data-split-chip-group="${esc(item.id)}">
        <span class="text-[10px] font-semibold uppercase tracking-wider text-white/45 mr-0.5">Split:</span>
        <button
          type="button"
          data-split-chip=""
          class="split-chip is-selected px-2.5 py-0.5 rounded-full border text-[10px] font-semibold bg-white/18 border-white/45 text-white cursor-pointer transition-all"
        >Split All</button>
        ${splitPool.map((t) => `
          <button
            type="button"
            data-split-chip="${esc(t.id)}"
            class="split-chip inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border text-[10px] font-semibold bg-black/35 border-white/12 text-white/70 hover:text-white hover:bg-white/12 cursor-pointer transition-all"
          >
            ${renderTravelerAvatarHtml(t, { size: 'xs' })}
            <span>${esc(t.name)}</span>
          </button>
        `).join('')}
      </div>
    ` : '';

    const forTravelerOptionsHtml = travelers.length > 0
      ? `<option value="" class="bg-slate-900">For: Any / All</option>` +
        travelers.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900">For: ${esc(t.name)}</option>`).join('')
      : '';

    const paidByOptionsHtml = splitPool.length > 1
      ? `<option value="" class="bg-slate-900">Paid by: Any</option>` +
        splitPool.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900">Paid: ${esc(t.name)}</option>`).join('')
      : '';

    return `
      <div
        data-budget-row-id="${esc(item.id)}"
        class="group rounded-2xl border ${item.isExcluded ? 'border-rose-400/20 bg-black/25 opacity-60' : isExpanded ? 'border-sky-400/40 bg-white/[0.06] shadow-lg shadow-sky-950/30' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.055] hover:border-white/20'} p-3 sm:p-3.5 transition-all duration-300 space-y-2.5"
      >
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <span title="${esc(catMeta.label)}" class="cat-icon-badge ${esc(catMeta.anim || '')} w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-md ${catMeta.style}">
              ${ICONS[catMeta.icon] || ICONS.wallet}
            </span>
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-sm font-semibold text-white/95 break-words ${item.isExcluded ? 'line-through text-white/50' : ''}">${esc(item.label)}</span>
                ${sourceBadgeHtml}
                ${isForeign ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 border border-indigo-400/35 text-indigo-200 tabular-nums">${esc(itemCur)}</span>` : ''}
                ${item.isExcluded ? `<span class="text-[10px] font-semibold text-rose-300">Excluded from total</span>` : ''}
              </div>
              <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/50">
                <span>${esc(catMeta.label)}</span>
                ${item.note ? `<span>·</span><span class="truncate max-w-md">${esc(item.note)}</span>` : ''}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap sm:flex-nowrap items-center justify-between md:justify-end gap-2 shrink-0">
            <div class="grid grid-cols-2 sm:flex sm:items-center gap-2 flex-1 sm:flex-none">
              <div>
                <span class="block text-[9px] font-bold uppercase tracking-wider text-white/45 mb-0.5">Estimated (${esc(itemCur)})</span>
                <div class="relative">
                  <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-white/45">${esc(getCurrencySymbol(itemCur, budget))}</span>
                  <input
                    type="number"
                    inputmode="decimal"
                    min="0"
                    step="any"
                    value="${estVal}"
                    data-budget-est="${esc(item.id)}"
                    aria-label="Estimated cost for ${esc(item.label)}"
                    class="w-full sm:w-[92px] rounded-xl border border-white/12 bg-black/45 pl-7 pr-2 py-1.5 text-xs font-semibold text-right text-white focus:outline-none focus:ring-2 focus:ring-orange-400/40 tabular-nums"
                  />
                </div>
                ${isForeign ? `<div class="text-[9px] text-white/45 text-right tabular-nums mt-0.5">≈ ${esc(formatMoney(estHome, homeCur))}</div>` : ''}
              </div>

              <div>
                <span class="block text-[9px] font-bold uppercase tracking-wider text-sky-300/80 mb-0.5">Final (${esc(itemCur)})</span>
                ${entries.length > 0 ? `
                  <button
                    type="button"
                    data-toggle-breakdown="${esc(item.id)}"
                    title="Click to view or split itemized final costs"
                    class="w-full sm:w-[96px] rounded-xl border border-sky-400/45 bg-gradient-to-r from-sky-500/20 to-indigo-500/20 hover:from-sky-500/35 hover:to-indigo-500/35 px-2.5 py-1.5 text-xs font-bold text-right text-sky-100 tabular-nums transition-all cursor-pointer shadow-sm"
                  >${esc(formatMoney(finVal, itemCur, { compact: true }))}</button>
                ` : `
                  <div class="relative">
                    <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-sky-300/65">${esc(getCurrencySymbol(itemCur, budget))}</span>
                    <input
                      type="number"
                      inputmode="decimal"
                      min="0"
                      step="any"
                      placeholder="—"
                      value="${hasFinal ? finVal : ''}"
                      data-budget-final="${esc(item.id)}"
                      aria-label="Final cost for ${esc(item.label)}"
                      class="w-full sm:w-[96px] rounded-xl border border-sky-400/25 bg-sky-500/10 pl-7 pr-2 py-1.5 text-xs font-semibold text-right text-sky-100 placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-sky-400/50 tabular-nums"
                    />
                  </div>
                `}
                ${isForeign && finHome !== null ? `<div class="text-[9px] text-sky-300/75 text-right tabular-nums mt-0.5">≈ ${esc(formatMoney(finHome, homeCur))}</div>` : ''}
              </div>
            </div>

            <div class="flex items-center gap-0.5 shrink-0 sm:ml-1">
              <button type="button" data-edit-budget="${esc(item.id)}" title="Edit expense, currency & split" class="p-1.5 rounded-xl text-white/55 hover:text-sky-300 hover:bg-sky-400/15 cursor-pointer transition-colors">${ICONS.edit}</button>
              ${!isSynced ? `<button type="button" data-del-budget="${esc(item.id)}" title="Remove cost" class="p-1.5 rounded-xl text-white/45 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer transition-colors">${ICONS.trash}</button>` : ''}
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 md:pl-13">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-toggle-breakdown="${esc(item.id)}"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all duration-200 cursor-pointer ${
                entries.length > 0
                  ? 'bg-sky-400/18 hover:bg-sky-400/28 border border-sky-400/35 text-sky-200'
                  : 'bg-white/[0.06] hover:bg-white/15 border border-white/10 text-white/65 hover:text-white'
              }"
            >
              <span class="text-sky-300">${ICONS.receipt}</span>
              <span>${entries.length > 0 ? `${entries.length} Final Detail${entries.length === 1 ? '' : 's'} · Split` : '+ Final Details & Split'}</span>
              <span class="transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}">${ICONS.chevronDown}</span>
            </button>
          </div>
          <div data-diff-badge="${esc(item.id)}" class="shrink-0">${diffBadge}</div>
        </div>

        ${isExpanded ? `
          <div class="mt-2 rounded-2xl bg-black/45 border border-sky-400/25 p-3 sm:p-3.5 space-y-3 animate-slideDown">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider text-sky-300">Final Detail Breakdown &amp; Splits</span>
              <span class="text-xs font-bold text-white tabular-nums">
                ${finHome !== null ? esc(formatMoney(finHome, homeCur)) : esc(formatMoney(0, homeCur))}
                <span class="text-white/45 font-normal">/ ${esc(formatMoney(estHome, homeCur))} est.</span>
              </span>
            </div>

            ${estHome > 0 && finHome !== null ? `
              <div class="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-500 ${isOver ? 'bg-gradient-to-r from-orange-400 to-rose-500' : 'bg-gradient-to-r from-emerald-400 to-sky-400'}" style="width: ${pctUsed}%;"></div>
              </div>
            ` : ''}

            <div class="space-y-1.5">
              ${entries.length === 0 ? `
                <p class="text-[11px] text-white/50 leading-relaxed">
                  Choose <strong class="text-white/80">Split All</strong> or an <strong class="text-white/80">Individual Adult</strong>, and optionally tag any traveler (e.g. <strong class="text-white/80">Split All · For: Mylah · Mylah's Toy · $30</strong>).
                </p>
              ` : entries.map((entry, idx) => {
                  const eCur = entry.currency || itemCur;
                  const eHome = convertToHomeCurrency(entry.amount, eCur, budget);
                  const assignees = (entry.assigneeIds || []).map((id) => travelerById.get(id)).filter(Boolean);
                  const forTrv = entry.forTravelerId ? travelerById.get(entry.forTravelerId) : null;
                  const payer = entry.paidById ? travelerById.get(entry.paidById) : null;
                  const isSchedSynced = entry.sourceType === 'schedule' && Boolean(entry.sourceId);

                  return `
                    <div
                      data-budget-entry-id="${esc(entry.id)}"
                      class="group/sub flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-xl border px-3 py-2 animate-rowEnter ${
                        isSchedSynced
                          ? 'bg-sky-500/[0.07] hover:bg-sky-500/[0.12] border-sky-400/25'
                          : 'bg-white/[0.045] hover:bg-white/[0.08] border-white/10'
                      }"
                      style="animation-delay: ${idx * 30}ms;"
                    >
                      <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                        <span class="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-orange-400 to-sky-400 shrink-0"></span>
                        <span class="text-xs font-medium text-white/95 break-words">${esc(entry.detail)}</span>
                        ${isSchedSynced ? `
                          <button
                            type="button"
                            data-jump-source-type="schedule"
                            data-jump-source-id="${esc(entry.sourceId)}"
                            data-jump-source-day="${esc(entry.sourceDayId || '')}"
                            title="Synced from Day Schedule · Click to jump to itinerary stop"
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/18 hover:bg-sky-500/32 border border-sky-400/40 text-[10px] font-bold text-sky-200 transition-all cursor-pointer shrink-0"
                          >
                            <span>${ICONS.syncLink}</span>
                            <span>${esc(entry.sourceBadge || 'Schedule')}</span>
                          </button>
                        ` : ''}
                        ${assignees.length > 0
                          ? assignees.map((t) => {
                              const tc = TRAVELER_COLORS[t.color] || TRAVELER_COLORS.sky;
                              return `<span class="inline-flex items-center gap-1 pl-0.5 pr-2 py-0.5 rounded-full border text-[10px] font-semibold ${tc.chip}">${renderTravelerAvatarHtml(t, { size: 'xs' })}<span>${esc(t.name)}</span></span>`;
                            }).join('')
                          : `<span class="px-2 py-0.5 rounded-full bg-white/8 border border-white/12 text-[10px] font-medium text-white/65">Split All</span>`
                        }
                        ${forTrv ? `
                          <span class="inline-flex items-center gap-1 pl-0.5 pr-2 py-0.5 rounded-full border text-[10px] font-semibold ${(TRAVELER_COLORS[forTrv.color] || TRAVELER_COLORS.rose).chip}">
                            ${renderTravelerAvatarHtml(forTrv, { size: 'xs' })}
                            <span>For: ${esc(forTrv.name)}</span>
                          </span>
                        ` : ''}
                        ${payer ? `
                          <span class="inline-flex items-center gap-1 text-[10px] text-emerald-300/90">
                            ${renderTravelerAvatarHtml(payer, { size: 'xs' })}
                            <span>Paid by ${esc(payer.name)}</span>
                          </span>
                        ` : ''}
                      </div>
                      <div class="flex items-center gap-2 shrink-0 ml-auto">
                        <div class="text-right tabular-nums">
                          <span class="text-xs font-bold text-sky-200">${esc(formatMoney(entry.amount, eCur))}</span>
                          ${eCur !== homeCur ? `<span class="block text-[9px] text-white/45">≈ ${esc(formatMoney(eHome, homeCur))}</span>` : ''}
                        </div>
                        <button
                          type="button"
                          data-del-entry-item="${esc(item.id)}"
                          data-del-entry-id="${esc(entry.id)}"
                          title="${isSchedSynced ? 'Unlink & remove synced stop cost' : 'Remove detail'}"
                          class="p-1 rounded-lg text-white/40 hover:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                        >${ICONS.close}</button>
                      </div>
                    </div>
                  `;
                }).join('')}
            </div>

            <form data-add-entry-form="${esc(item.id)}" class="space-y-2.5 pt-1 border-t border-white/8">
              ${splitChipsHtml}
              <div class="flex flex-wrap items-center gap-1.5">
                <input type="hidden" name="assigneeId" value="" />
                <input
                  type="text"
                  name="detail"
                  placeholder="Detail (e.g. Mylah's Toy, Ramen)"
                  class="w-full sm:flex-1 sm:min-w-[140px] rounded-xl border border-white/15 bg-black/55 px-3 py-1.5 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
                ${forTravelerOptionsHtml ? `
                  <select name="forTravelerId" aria-label="For traveler" class="flex-1 sm:flex-none rounded-xl border border-rose-400/25 bg-black/55 px-2.5 py-1.5 text-[11px] font-semibold text-white/90 focus:outline-none cursor-pointer">
                    ${forTravelerOptionsHtml}
                  </select>
                ` : ''}
                <div class="relative w-28 sm:w-24 shrink-0">
                  <span data-entry-cur-sym class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-sky-300/70">${esc(getCurrencySymbol(itemCur, budget))}</span>
                  <input
                    type="number"
                    inputmode="decimal"
                    name="amount"
                    min="0"
                    step="any"
                    placeholder="0.00"
                    class="w-full rounded-xl border border-sky-400/25 bg-sky-500/10 pl-7 pr-2 py-1.5 text-xs font-semibold text-right text-sky-100 placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-sky-400/50 tabular-nums"
                  />
                </div>
                <select name="currency" aria-label="Entry currency" class="rounded-xl border border-white/15 bg-black/55 px-2 py-1.5 text-[11px] font-semibold text-white/85 focus:outline-none cursor-pointer">
                  ${currencySelectOptions}
                </select>
                ${paidByOptionsHtml ? `
                  <select name="paidById" aria-label="Who paid" class="rounded-xl border border-white/15 bg-black/55 px-2 py-1.5 text-[11px] font-medium text-white/80 focus:outline-none cursor-pointer">
                    ${paidByOptionsHtml}
                  </select>
                ` : ''}
                <button
                  type="submit"
                  class="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-orange-500/90 to-sky-500/90 hover:from-orange-400 hover:to-sky-400 text-white text-xs font-semibold shadow-md transition-all hover:scale-105 active:scale-95 cursor-pointer shrink-0"
                >+ Add</button>
              </div>
            </form>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  // Bind Expense Row & Nested Entry Listeners
  rContainer.querySelectorAll('[data-jump-source-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sType = btn.dataset.jumpSourceType;
      const sId = btn.dataset.jumpSourceId;
      const sDay = btn.dataset.jumpSourceDay;
      if (sType === 'booki') plannerHooks.scrollToReservationCard(sId);
      if (sType === 'schedule') plannerHooks.scrollToTimelineEvent(sDay, sId);
    });
  });

  rContainer.querySelectorAll('[data-budget-est]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const row = budget.items.find((i) => i.id === inp.dataset.budgetEst);
      if (!row) return;
      row.estimated = Math.max(0, Number(inp.value) || 0);
      syncBudgetRowBackToSource(row);
      updateRowDiffBadge(row);
      updateBudgetTotals();
      scheduleCloudSave();
    });
  });

  rContainer.querySelectorAll('[data-budget-final]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const row = budget.items.find((i) => i.id === inp.dataset.budgetFinal);
      if (!row) return;
      row.final = inp.value === '' ? null : Math.max(0, Number(inp.value) || 0);
      syncBudgetRowBackToSource(row);
      updateRowDiffBadge(row);
      updateBudgetTotals(true);
      scheduleCloudSave();
    });
  });

  rContainer.querySelectorAll('[data-toggle-breakdown]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleBreakdown;
      if (appStore.expandedBudgetIds.has(id)) appStore.expandedBudgetIds.delete(id);
      else appStore.expandedBudgetIds.add(id);
      renderBudget();
    });
  });

  rContainer.querySelectorAll('[data-add-entry-form]').forEach((form) => {
    const hiddenAssignee = form.querySelector('input[name="assigneeId"]');
    const curSel = form.querySelector('select[name="currency"]');
    const symEl = form.querySelector('[data-entry-cur-sym]');

    form.querySelectorAll('[data-split-chip]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const pickedId = chip.dataset.splitChip || '';
        if (hiddenAssignee) hiddenAssignee.value = pickedId;
        form.querySelectorAll('[data-split-chip]').forEach((c) => {
          const isSel = (c.dataset.splitChip || '') === pickedId;
          c.classList.toggle('is-selected', isSel);
          c.classList.toggle('bg-white/18', isSel);
          c.classList.toggle('border-white/45', isSel);
          c.classList.toggle('text-white', isSel);
          c.classList.toggle('bg-black/35', !isSel);
          c.classList.toggle('border-white/12', !isSel);
          c.classList.toggle('text-white/70', !isSel);
        });
      });
    });

    curSel?.addEventListener('change', () => {
      if (symEl) symEl.textContent = getCurrencySymbol(curSel.value, budget);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const row = budget.items.find((i) => i.id === form.dataset.addEntryForm);
      if (!row) return;
      const detailInp = form.querySelector('input[name="detail"]');
      const amountInp = form.querySelector('input[name="amount"]');
      const forSel = form.querySelector('select[name="forTravelerId"]');
      const paidSel = form.querySelector('select[name="paidById"]');

      let rawDetail = detailInp.value.trim();
      const amountRaw = amountInp.value.trim();
      if (amountRaw === '') {
        return showToast('Enter a cost amount to add', 'error');
      }

      const pickedAssigneeId = hiddenAssignee?.value || '';
      let forTravelerId = forSel?.value || '';

      if (!forTravelerId && rawDetail) {
        const low = rawDetail.toLowerCase();
        const matchedAny = travelers.find((t) => {
          const n = t.name.toLowerCase();
          return n.length >= 2 && (low === n || low.startsWith(`${n} `) || low.startsWith(`${n}'`) || low.startsWith(`${n}-`) || low.startsWith(`${n}:`));
        });
        if (matchedAny) {
          forTravelerId = matchedAny.id;
        }
      }

      if (!rawDetail) {
        const forTrv = travelers.find((t) => t.id === forTravelerId);
        const splitTrv = splitPool.find((t) => t.id === pickedAssigneeId);
        rawDetail = forTrv
          ? `For ${forTrv.name}`
          : splitTrv
            ? `${splitTrv.name}'s share`
            : 'Receipt item';
      }

      const amount = Math.max(0, Number(amountRaw) || 0);
      const entryCur = curSel?.value || row.currency || homeCur;
      const paidById = paidSel?.value || '';

      if (!Array.isArray(row.finalEntries)) row.finalEntries = [];
      if (row.finalEntries.length === 0 && row.final !== null && row.final !== '' && Number(row.final) > 0) {
        row.finalEntries.push({
          id: uid('fe'),
          detail: 'Previous Final Entry',
          amount: Number(row.final),
          currency: row.currency || homeCur,
          assigneeIds: [],
          forTravelerId: '',
          paidById: '',
          sourceType: '',
          sourceId: '',
          sourceDayId: '',
          sourceBadge: ''
        });
      }

      row.finalEntries.push({
        id: uid('fe'),
        detail: rawDetail,
        amount,
        currency: entryCur,
        assigneeIds: pickedAssigneeId ? [pickedAssigneeId] : [],
        forTravelerId,
        paidById,
        sourceType: '',
        sourceId: '',
        sourceDayId: '',
        sourceBadge: ''
      });
      row.final = getItemFinalCost(row, budget);
      syncBudgetRowBackToSource(row);
      appStore.expandedBudgetIds.add(row.id);
      renderBudget();
      updateBudgetTotals(true);
      scheduleCloudSave();
      showToast(`Added "${rawDetail}" (${formatMoney(amount, entryCur)})`);
    });
  });

  rContainer.querySelectorAll('[data-del-entry-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = budget.items.find((i) => i.id === btn.dataset.delEntryItem);
      if (!row || !Array.isArray(row.finalEntries)) return;
      const removedEntry = row.finalEntries.find((e) => e.id === btn.dataset.delEntryId);
      row.finalEntries = row.finalEntries.filter((e) => e.id !== btn.dataset.delEntryId);
      row.final = row.finalEntries.length > 0 ? getItemFinalCost(row, budget) : null;
      syncBudgetRowBackToSource(row);

      let wasScheduleSynced = false;
      if (removedEntry?.sourceType === 'schedule' && removedEntry?.sourceId) {
        wasScheduleSynced = unlinkScheduleNestedEntry(removedEntry.sourceId);
      }

      renderBudget();
      updateBudgetTotals(true);
      scheduleCloudSave();
      showToast(wasScheduleSynced ? 'Synced stop cost unlinked & removed' : 'Final detail removed');
    });
  });

  rContainer.querySelectorAll('[data-edit-budget]').forEach((btn) => {
    btn.addEventListener('click', () => budgetDetailHooks.openBudgetModal(btn.dataset.editBudget));
  });

  rContainer.querySelectorAll('[data-del-budget]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = budget.items.find((i) => i.id === btn.dataset.delBudget);
      if (!item) return;
      const nestedStops = (item.finalEntries || []).filter((e) => e.sourceType === 'schedule' && e.sourceId);
      openConfirmDeleteModal({
        title: 'Delete Budget Expense',
        itemName: `${item.label} (${formatMoney(item.estimated, item.currency || homeCur)} est.)`,
        detail: nestedStops.length > 0
          ? `This will remove this expense and unlink ${nestedStops.length} synced Day Schedule stop${nestedStops.length === 1 ? '' : 's'} from Budget.`
          : 'Do you want to remove this expense from your budget estimator?',
        onConfirm: () => {
          nestedStops.forEach((e) => unlinkScheduleNestedEntry(e.sourceId));
          budget.items = budget.items.filter((i) => i.id !== item.id);
          appStore.expandedBudgetIds.delete(item.id);
          renderBudget();
          scheduleCloudSave();
          showToast('Budget item removed');
        }
      });
    });
  });
}

/**
 * TAB 2: TRAVELERS (Cute Avatars + 1-Tap Import NestKnot Family + Address + Auto Est. Share)
 */
function renderTravelersTab(analytics) {
  const budget = appStore.state.budget;
  const homeCur = analytics.homeCur || 'USD';
  const curSym = getCurrencySymbol(homeCur, budget);
  const summaryEl = document.getElementById('travelersSummaryPills');
  const container = document.getElementById('travelersContainer');
  if (!container) return;

  const counts = getTravelerCounts(budget);
  const adultSplitById = new Map((analytics.travelerSplits || []).map((s) => [s.traveler.id, s]));
  const canImportFamily = isEmbeddedInNestKnot() && Array.isArray(appStore.nestknotProfiles) && appStore.nestknotProfiles.length > 0;

  if (summaryEl) {
    const shareNoticeText = analytics.customShareOverByHome > 0.01
      ? `Custom shares exceed trip total by <strong class="text-rose-200">${esc(formatMoney(analytics.customShareOverByHome, homeCur))}</strong>`
      : analytics.hasCustomRebalance
        ? `Remaining <strong class="text-emerald-200">${esc(formatMoney(analytics.remainingPoolHome, homeCur))}</strong> auto-balanced across other adult(s)`
        : '';

    summaryEl.innerHTML = `
      <div class="flex flex-wrap items-center gap-2">
        <span class="px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-xs font-semibold text-sky-200 tabular-nums">${counts.adults} Adult${counts.adults === 1 ? '' : 's'}</span>
        <span class="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-xs font-semibold text-amber-200 tabular-nums">${counts.kids} Kid${counts.kids === 1 ? '' : 's'}</span>
        <span class="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-xs font-semibold text-rose-200 tabular-nums">${counts.infants} Infant${counts.infants === 1 ? '' : 's'}</span>
        <span id="travelersShareNotice" class="${shareNoticeText ? '' : 'hidden'} px-2.5 py-1 rounded-full bg-black/35 border border-white/12 text-[11px] text-white/70 tabular-nums">${shareNoticeText}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        ${canImportFamily ? `
          <button type="button" id="importNestKnotFamilyBtn" title="Import family members, age groups &amp; allergy/diet notes from NestKnot People" class="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-gradient-to-r from-orange-500/25 to-sky-500/25 hover:from-orange-500/40 hover:to-sky-500/40 border border-sky-400/45 text-white transition-all cursor-pointer">🏡 Import Family (${appStore.nestknotProfiles.length})</button>
        ` : ''}
        <button type="button" data-quick-add-trv="adult" class="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-white/10 hover:bg-sky-500/25 border border-white/15 text-white transition-all cursor-pointer">+ Adult</button>
        <button type="button" data-quick-add-trv="kid" class="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-white/10 hover:bg-amber-500/25 border border-white/15 text-white transition-all cursor-pointer">+ Kid</button>
        <button type="button" data-quick-add-trv="infant" class="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-white/10 hover:bg-rose-500/25 border border-white/15 text-white transition-all cursor-pointer">+ Infant</button>
      </div>
    `;

    document.getElementById('importNestKnotFamilyBtn')?.addEventListener('click', importNestKnotFamilyIntoTrip);

    summaryEl.querySelectorAll('[data-quick-add-trv]').forEach((btn) => {
      btn.addEventListener('click', () => budgetDetailHooks.openTravelerModal(null, btn.dataset.quickAddTrv));
    });
  }

  const travelers = Array.isArray(budget.travelers) ? budget.travelers : [];
  if (travelers.length === 0) {
    container.innerHTML = `
      <div class="col-span-full rounded-2xl border border-dashed border-white/15 bg-black/25 p-7 text-center space-y-2.5">
        <p class="text-xs sm:text-sm text-white/65">Add each traveler's name, cute avatar, address, age group, dietary notes, and estimated share.</p>
        <div class="flex flex-wrap items-center justify-center gap-2">
          ${canImportFamily ? `
            <button type="button" id="emptyImportFamilyBtn" class="px-4 py-2 rounded-xl text-xs font-semibold bg-white/12 hover:bg-sky-500/30 border border-sky-400/45 text-white cursor-pointer">🏡 Import NestKnot Family</button>
          ` : ''}
          <button type="button" id="emptyAddTravelerBtn" class="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-orange-500 to-sky-500 text-white cursor-pointer">+ Add First Traveler</button>
        </div>
      </div>
    `;
    document.getElementById('emptyImportFamilyBtn')?.addEventListener('click', importNestKnotFamilyIntoTrip);
    document.getElementById('emptyAddTravelerBtn')?.addEventListener('click', () => {
      budgetDetailHooks.openTravelerModal(null, 'adult');
    });
    return;
  }

  container.innerHTML = travelers.map((trv, idx) => {
    const grpMeta = TRAVELER_GROUPS[trv.group] || TRAVELER_GROUPS.adult;
    const isAdult = trv.group === 'adult';
    const addrMapUrl = trv.address ? getStopMapUrl(trv.address) : '';
    const adultSplit = isAdult ? adultSplitById.get(trv.id) : null;
    const isCustomShare = adultSplit?.shareSource === 'custom';
    const isRemainingShare = adultSplit?.shareSource === 'remaining';
    const placeholderNum = adultSplit ? formatInputNumber(adultSplit.totalShare, homeCur, budget) : '0.00';

    const shareBadgeCls = isCustomShare
      ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
      : isRemainingShare
        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
        : 'bg-white/8 border-white/12 text-white/50';
    const shareBadgeText = isCustomShare ? 'Custom' : isRemainingShare ? 'Auto Bal.' : 'Auto';
    const shareInputTone = isCustomShare
      ? 'border-sky-400/55 text-sky-100 placeholder:text-white/30 focus:ring-sky-400/50'
      : isRemainingShare
        ? 'border-emerald-400/45 text-emerald-100 placeholder:text-emerald-200/95 focus:ring-emerald-400/45'
        : 'border-white/15 text-sky-100 placeholder:text-sky-200/70 focus:ring-sky-400/45';

    return `
      <article class="traveler-card group/trv rounded-2xl border border-white/12 bg-white/[0.035] hover:bg-white/[0.065] hover:border-white/25 p-3.5 sm:p-4 flex flex-col justify-between gap-3 transition-all duration-300 animate-fadeUp" style="animation-delay: ${idx * 45}ms;">
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-center gap-3 min-w-0">
              ${renderTravelerAvatarHtml(trv, { size: 'lg' })}
              <div class="min-w-0">
                <h4 class="text-sm sm:text-base font-bold text-white truncate">${esc(trv.name)}</h4>
                <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span class="px-2 py-0.2 rounded-full border text-[10px] font-bold ${grpMeta.badge}">${esc(grpMeta.label)} · ${esc(grpMeta.sub)}</span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-0.5 shrink-0 opacity-100 sm:opacity-0 sm:group-hover/trv:opacity-100 transition-opacity">
              <button type="button" data-edit-trv="${esc(trv.id)}" title="Edit Traveler" class="p-1.5 rounded-lg text-white/55 hover:text-sky-300 hover:bg-sky-400/15 cursor-pointer">${ICONS.edit}</button>
              <button type="button" data-del-trv="${esc(trv.id)}" title="Remove Traveler" class="p-1.5 rounded-lg text-white/45 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer">${ICONS.trash}</button>
            </div>
          </div>

          <div class="space-y-1.5 text-[11px]">
            ${trv.address ? `
              <div class="flex items-start gap-2 rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-1.5 text-white/85">
                <span class="text-sky-300 shrink-0 mt-0.5">${ICONS.pin}</span>
                ${addrMapUrl ? `
                  <a href="${esc(addrMapUrl)}" target="_blank" rel="noopener noreferrer" class="break-words hover:text-sky-300 transition-colors underline decoration-white/20 hover:decoration-sky-300">
                    ${esc(getStopLocationLabel(trv.address))}
                  </a>
                ` : `<span class="break-words">${esc(trv.address)}</span>`}
              </div>
            ` : ''}
            ${trv.dietary ? `
              <div class="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-400/25 px-2.5 py-1.5 text-amber-100">
                <span class="font-bold text-amber-300 shrink-0">Dietary:</span>
                <span class="break-words">${esc(trv.dietary)}</span>
              </div>
            ` : ''}
            ${trv.gearNeeds ? `
              <div class="flex items-start gap-2 rounded-xl bg-sky-500/10 border border-sky-400/25 px-2.5 py-1.5 text-sky-100">
                <span class="font-bold text-sky-300 shrink-0">Needs:</span>
                <span class="break-words">${esc(trv.gearNeeds)}</span>
              </div>
            ` : ''}
            ${trv.loyalty ? `
              <div class="flex items-start gap-2 rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-1.5 text-white/80">
                <span class="font-bold text-white/55 shrink-0">Travel Info:</span>
                <span class="break-words">${esc(trv.loyalty)}</span>
              </div>
            ` : ''}
            ${trv.notes ? `
              <p class="text-white/60 leading-relaxed px-1 break-words">${esc(trv.notes)}</p>
            ` : ''}
            ${!trv.address && !trv.dietary && !trv.gearNeeds && !trv.loyalty && !trv.notes ? `
              <button type="button" data-edit-trv="${esc(trv.id)}" class="w-full text-left rounded-xl border border-dashed border-white/12 bg-black/20 hover:bg-white/[0.05] px-3 py-2 text-[11px] text-white/45 hover:text-white/75 transition-colors cursor-pointer">
                + Add address, dietary, seat, car seat, or travel notes
              </button>
            ` : ''}
          </div>
        </div>

        <div class="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-toggle-trv-doc="${esc(trv.id)}"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold transition-all cursor-pointer ${
              trv.docReady
                ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                : 'bg-black/30 border-white/15 text-white/55 hover:text-white'
            }"
          >
            <span>${ICONS.shieldCheck}</span>
            <span>${trv.docReady ? 'ID / Passport Ready' : 'Mark ID Ready'}</span>
          </button>

          ${isAdult ? `
            <div class="flex items-center gap-1.5">
              <div class="flex flex-col items-end leading-tight">
                <span class="text-[9px] font-bold uppercase tracking-wider text-white/50">Est. Share</span>
                <span data-trv-share-badge="${esc(trv.id)}" class="px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${shareBadgeCls}">${shareBadgeText}</span>
              </div>
              <div class="relative w-[92px]">
                <span class="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-sky-300/75">${esc(curSym)}</span>
                <input
                  type="number"
                  inputmode="decimal"
                  min="0"
                  step="any"
                  placeholder="${esc(placeholderNum)}"
                  value="${isCustomShare ? Number(trv.estShare) : ''}"
                  data-trv-est-share="${esc(trv.id)}"
                  aria-label="Estimated share for ${esc(trv.name)}"
                  title="Type a custom share to auto-calculate the remaining balance for other adult(s)"
                  class="w-full rounded-xl border bg-black/45 pl-6 pr-2 py-1 text-xs font-bold text-right focus:outline-none focus:ring-2 tabular-nums transition-all ${shareInputTone}"
                />
              </div>
              <button
                type="button"
                data-reset-trv-share="${esc(trv.id)}"
                title="Reset to automatic share"
                class="${isCustomShare ? '' : 'hidden'} p-1 rounded-lg text-white/45 hover:text-sky-200 hover:bg-white/10 transition-colors cursor-pointer"
              >${ICONS.refresh}</button>
            </div>
          ` : ''}
        </div>
      </article>
    `;
  }).join('');

  container.querySelectorAll('[data-edit-trv]').forEach((btn) => {
    btn.addEventListener('click', () => budgetDetailHooks.openTravelerModal(btn.dataset.editTrv));
  });

  container.querySelectorAll('[data-trv-est-share]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const trvId = inp.dataset.trvEstShare;
      const raw = inp.value.trim();
      applyAdultEstShare(budget, trvId, raw === '' ? null : Math.max(0, Number(raw) || 0));
      const nextAnalytics = getBudgetAnalytics(appStore.state);
      syncTravelerEstShareInputsInPlace(nextAnalytics, trvId);
      renderSplitAndFxTab(nextAnalytics);
      scheduleCloudSave();
    });
  });

  container.querySelectorAll('[data-reset-trv-share]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const trvId = btn.dataset.resetTrvShare;
      applyAdultEstShare(budget, trvId, null);
      const nextAnalytics = getBudgetAnalytics(appStore.state);
      syncTravelerEstShareInputsInPlace(nextAnalytics);
      renderSplitAndFxTab(nextAnalytics);
      scheduleCloudSave();
      showToast('Est. Share reset to auto');
    });
  });

  container.querySelectorAll('[data-toggle-trv-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const trv = travelers.find((t) => t.id === btn.dataset.toggleTrvDoc);
      if (!trv) return;
      trv.docReady = !trv.docReady;
      renderBudget();
      scheduleCloudSave();
    });
  });

  container.querySelectorAll('[data-del-trv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const trv = travelers.find((t) => t.id === btn.dataset.delTrv);
      if (!trv) return;
      if (travelers.length <= 1) {
        return showToast('Keep at least 1 traveler in the trip', 'error');
      }
      openConfirmDeleteModal({
        title: 'Remove Traveler',
        itemName: trv.name,
        detail: 'Any costs assigned exclusively to this traveler will automatically fall back to shared.',
        onConfirm: () => {
          budget.travelers = travelers.filter((t) => t.id !== trv.id);
          syncTravelerCountsOnBudget(budget);
          renderBudget();
          scheduleCloudSave();
          showToast(`Removed ${trv.name}`);
        }
      });
    });
  });
}

/**
 * TAB 3: SPLIT & FX (All Travelers Spend Breakdown [Cute Avatars + Auto Balance] + Multi-Country FX Calculator)
 */
let quickCalcState = {
  amount: 100,
  fromCur: '',
  toCur: '',
  taxPct: 0,
  tipPct: 0
};

function renderSplitAndFxTab(analytics) {
  const splitEl = document.getElementById('budgetSplitContainer');
  const fxEl = document.getElementById('budgetFxConverterContainer');
  const budget = appStore.state.budget;
  const allCurrencies = getAllCurrencies(budget);
  const { homeCur, tripCur, tripCurrencies, allTravelerBreakdowns, settlements, trackedPaidTotal } = analytics;

  if (splitEl) {
    const maxDisplay = Math.max(1, ...allTravelerBreakdowns.map((s) => s.displayAmount));

    const cardsHtml = allTravelerBreakdowns.map((s) => {
      const tc = TRAVELER_COLORS[s.traveler.color] || TRAVELER_COLORS.sky;
      const grpMeta = TRAVELER_GROUPS[s.traveler.group] || TRAVELER_GROUPS.adult;
      const barPct = s.displayAmount > 0 ? Math.max(4, Math.round((s.displayAmount / maxDisplay) * 100)) : 0;
      const convText = formatMultiTripConversions(s.displayAmount, tripCurrencies, budget, { compact: true, maxShown: 2 });

      if (s.isAdult) {
        const isCustom = s.shareSource === 'custom';
        const isRemaining = s.shareSource === 'remaining';
        return `
          <div class="rounded-2xl bg-black/35 border border-white/10 p-3.5 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                ${renderTravelerAvatarHtml(s.traveler, { size: 'md' })}
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="text-sm font-bold text-white truncate">${esc(s.traveler.name)}</span>
                  <span class="px-1.5 py-0.2 rounded-full border text-[9px] font-bold uppercase ${grpMeta.badge}">${esc(grpMeta.label)}</span>
                  ${isCustom
                    ? `<span class="px-1.5 py-0.2 rounded-full bg-sky-500/18 border border-sky-400/35 text-[9px] font-bold text-sky-200">Custom</span>`
                    : isRemaining
                      ? `<span class="px-1.5 py-0.2 rounded-full bg-emerald-500/18 border border-emerald-400/35 text-[9px] font-bold text-emerald-200">Auto Bal.</span>`
                      : ''
                  }
                </div>
              </div>
              <div class="text-right tabular-nums shrink-0">
                <span class="text-sm font-bold text-white">${esc(formatMoney(s.displayAmount, homeCur))}</span>
                ${convText && s.displayAmount > 0 ? `<span class="block text-[10px] text-sky-300/80">${esc(convText)}</span>` : ''}
              </div>
            </div>
            <div class="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div class="h-full rounded-full bg-gradient-to-r ${tc.avatar} transition-all duration-500" style="width: ${barPct}%;"></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/55 tabular-nums">
              <span>
                ${isRemaining
                  ? `Remaining balance of <strong class="text-white/80">${esc(formatMoney(analytics.projectedTotalHome, homeCur))}</strong> trip total`
                  : `Direct: <strong class="text-white/80">${esc(formatMoney(s.directShare, homeCur))}</strong> · Shared: <strong class="text-white/80">${esc(formatMoney(s.sharedPortion, homeCur))}</strong>`
                }${s.forTotalHome > 0 ? ` · For ${esc(s.traveler.name)}: <strong class="text-orange-200">${esc(formatMoney(s.forTotalHome, homeCur))}</strong>` : ''}
              </span>
              ${s.totalPaid > 0 ? `<span class="text-emerald-300 font-semibold">Paid: ${esc(formatMoney(s.totalPaid, homeCur))}</span>` : ''}
            </div>
          </div>
        `;
      }

      return `
        <div class="rounded-2xl bg-black/25 border border-dashed border-white/14 p-3.5 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              ${renderTravelerAvatarHtml(s.traveler, { size: 'md' })}
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <span class="text-sm font-bold text-white truncate">${esc(s.traveler.name)}</span>
                <span class="px-1.5 py-0.2 rounded-full border text-[9px] font-bold uppercase ${grpMeta.badge}">${esc(grpMeta.label)}</span>
                <span class="px-1.5 py-0.2 rounded-full bg-white/8 border border-white/12 text-[9px] font-semibold text-white/65">Direct Only</span>
              </div>
            </div>
            <div class="text-right tabular-nums shrink-0">
              <span class="text-sm font-bold ${s.displayAmount > 0 ? 'text-orange-200' : 'text-white/50'}">${esc(formatMoney(s.displayAmount, homeCur))}</span>
              ${convText && s.displayAmount > 0 ? `<span class="block text-[10px] text-sky-300/80">${esc(convText)}</span>` : ''}
            </div>
          </div>
          <div class="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r ${tc.avatar} transition-all duration-500" style="width: ${barPct}%;"></div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/55 tabular-nums">
            <span>
              ${s.forCount > 0
                ? `Direct: <strong class="text-white/85">${esc(formatMoney(s.forTotalHome, homeCur))}</strong> (${s.forCount} item${s.forCount === 1 ? '' : 's'}) · Paid by Adults`
                : `No direct items yet — tag "For: ${esc(s.traveler.name)}" in Final Details`}
            </span>
            <span class="text-white/40">Excluded from Est. Share</span>
          </div>
        </div>
      `;
    }).join('');

    const settleHtml = settlements.length > 0
      ? `
        <div class="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-3.5 space-y-2">
          <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Suggested Settle Up (Adults)</div>
          <div class="space-y-1.5">
            ${settlements.map((st) => `
              <div class="flex items-center justify-between gap-2 text-xs text-white">
                <span class="inline-flex flex-wrap items-center gap-1.5">
                  ${renderTravelerAvatarHtml(st.from, { size: 'xs' })}
                  <strong>${esc(st.from.name)}</strong>
                  <span class="text-white/60">pays</span>
                  ${renderTravelerAvatarHtml(st.to, { size: 'xs' })}
                  <strong>${esc(st.to.name)}</strong>
                </span>
                <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 font-bold text-emerald-200 tabular-nums shrink-0">${esc(formatMoney(st.amount, homeCur))}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `
      : `
        <div class="rounded-2xl bg-black/25 border border-dashed border-white/12 px-3.5 py-3 text-[11px] text-white/50">
          ${trackedPaidTotal > 0
            ? 'Everyone is settled up!'
            : 'Tip: Pick a "Paid by" adult on Final Detail items to unlock automatic Settle Up calculations.'}
        </div>
      `;

    splitEl.innerHTML = `
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h4 class="text-sm font-bold text-white">Spend Breakdown</h4>
            <p class="text-[11px] text-white/55">Shows Adult shares (with automatic remaining balance) plus Direct items tagged for Kids &amp; Infants.</p>
          </div>
        </div>
        ${analytics.customShareOverByHome > 0.01 ? `
          <div class="rounded-xl bg-rose-500/12 border border-rose-400/35 px-3 py-2 text-[11px] text-rose-200 tabular-nums">
            Custom adult Est. Shares exceed the projected total by <strong>${esc(formatMoney(analytics.customShareOverByHome, homeCur))}</strong>.
          </div>
        ` : ''}
        <div class="space-y-2.5">${cardsHtml}</div>
        ${settleHtml}
      </div>
    `;
  }

  if (fxEl) {
    const defaultFrom = (quickCalcState.fromCur && allCurrencies[quickCalcState.fromCur])
      ? quickCalcState.fromCur
      : (tripCur || homeCur);
    const defaultTo = (quickCalcState.toCur && allCurrencies[quickCalcState.toCur])
      ? quickCalcState.toCur
      : (defaultFrom === homeCur ? (tripCur || 'EUR') : homeCur);
    quickCalcState.fromCur = defaultFrom;
    quickCalcState.toCur = defaultTo;

    const fxData = getEffectiveExchangeRate(defaultFrom, defaultTo, budget);
    const baseAmt = Math.max(0, Number(quickCalcState.amount) || 0);
    const taxAmt = baseAmt * ((Number(quickCalcState.taxPct) || 0) / 100);
    const tipAmt = baseAmt * ((Number(quickCalcState.tipPct) || 0) / 100);
    const withTaxTip = baseAmt + taxAmt + tipAmt;
    const feeMult = (defaultFrom !== defaultTo && budget.foreignFeePct > 0) ? (1 + budget.foreignFeePct / 100) : 1;
    const converted = withTaxTip * fxData.rate * feeMult;

    const quickPairChipsHtml = tripCurrencies.length > 0
      ? `
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] font-bold uppercase tracking-wider text-white/45 mr-0.5">Trip FX:</span>
          ${tripCurrencies.map((code) => {
            const active = defaultFrom === code && defaultTo === homeCur;
            return `
              <button
                type="button"
                data-fx-quick-pair="${esc(code)}"
                class="px-2.5 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer transition-all ${
                  active
                    ? 'bg-sky-500/28 border-sky-300/60 text-white shadow-sm'
                    : 'bg-black/35 border-white/12 text-white/70 hover:text-white hover:bg-white/12'
                }"
              >${esc(code)} → ${esc(homeCur)}</button>
            `;
          }).join('')}
        </div>
      `
      : '';

    fxEl.innerHTML = `
      <div class="rounded-2xl bg-gradient-to-br from-white/[0.05] to-sky-500/[0.06] border border-white/15 p-3.5 sm:p-4 space-y-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-200">${ICONS.calculator}</span>
            <div>
              <h4 class="text-sm font-bold text-white">Out-of-State &amp; Live FX Calculator</h4>
              <p class="text-[10px] text-white/55">Quick check for foreign prices, sales tax, tips &amp; card fees</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="fxRefreshRatesBtn" title="Refresh live exchange rates" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-white cursor-pointer">
              ${ICONS.refresh}
              <span>Live Rates</span>
            </button>
            <button type="button" id="fxOpenSettingsBtn" class="px-2.5 py-1 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[11px] font-semibold text-sky-100 cursor-pointer">
              + Currency / FX
            </button>
          </div>
        </div>

        ${quickPairChipsHtml}

        <!-- Amount + Currency Swap -->
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <div class="sm:col-span-4">
            <label class="block text-[10px] font-bold uppercase tracking-wider text-white/50 mb-1">Price / Bill</label>
            <input id="fxCalcAmount" type="number" inputmode="decimal" min="0" step="any" value="${baseAmt}" class="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-sm font-bold text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-400/40" />
          </div>
          <div class="sm:col-span-3">
            <label class="block text-[10px] font-bold uppercase tracking-wider text-white/50 mb-1">From</label>
            <select id="fxCalcFrom" class="w-full rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-xs font-semibold text-white cursor-pointer">
              ${Object.values(allCurrencies).map((c) => `<option value="${esc(c.code)}" class="bg-slate-900" ${c.code === defaultFrom ? 'selected' : ''}>${esc(c.code)}${c.isCustom ? ' ★' : ''}</option>`).join('')}
            </select>
          </div>
          <div class="sm:col-span-2 flex justify-center">
            <button type="button" id="fxSwapBtn" title="Swap currencies" class="w-full sm:w-9 h-9 rounded-xl bg-white/10 hover:bg-sky-500/30 border border-white/15 flex items-center justify-center text-sky-200 cursor-pointer transition-all">
              ${ICONS.arrowLeftRight}
            </button>
          </div>
          <div class="sm:col-span-3">
            <label class="block text-[10px] font-bold uppercase tracking-wider text-white/50 mb-1">To</label>
            <select id="fxCalcTo" class="w-full rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-xs font-semibold text-white cursor-pointer">
              ${Object.values(allCurrencies).map((c) => `<option value="${esc(c.code)}" class="bg-slate-900" ${c.code === defaultTo ? 'selected' : ''}>${esc(c.code)}${c.isCustom ? ' ★' : ''}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Tax & Tip Presets -->
        <div class="grid grid-cols-2 gap-2.5">
          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10px] text-white/55">
              <span class="font-bold uppercase tracking-wider">Sales / Hotel Tax %</span>
              <span class="tabular-nums text-white/80 font-semibold">${quickCalcState.taxPct}%</span>
            </div>
            <div class="flex flex-wrap gap-1">
              ${[0, 7.25, 9.5, 12, 15].map((pct) => `
                <button type="button" data-fx-tax="${pct}" class="px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${Number(quickCalcState.taxPct) === pct ? 'bg-orange-500/25 border-orange-400/50 text-orange-100' : 'bg-black/35 border-white/10 text-white/60 hover:text-white'}">${pct}%</button>
              `).join('')}
            </div>
          </div>

          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10px] text-white/55">
              <span class="font-bold uppercase tracking-wider">Tip / Service %</span>
              <span class="tabular-nums text-white/80 font-semibold">${quickCalcState.tipPct}%</span>
            </div>
            <div class="flex flex-wrap gap-1">
              ${[0, 10, 15, 18, 20].map((pct) => `
                <button type="button" data-fx-tip="${pct}" class="px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${Number(quickCalcState.tipPct) === pct ? 'bg-sky-500/25 border-sky-400/50 text-sky-100' : 'bg-black/35 border-white/10 text-white/60 hover:text-white'}">${pct}%</button>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Live Result Readout -->
        <div class="rounded-2xl bg-black/45 border border-sky-400/25 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-wider text-sky-300">Total Converted</div>
            <div class="text-xl sm:text-2xl font-bold bg-gradient-to-r from-orange-300 to-sky-300 bg-clip-text text-transparent tabular-nums mt-0.5">
              ${esc(formatMoney(converted, defaultTo))}
            </div>
            <div class="text-[10px] text-white/50 tabular-nums mt-0.5">
              ${esc(formatMoney(withTaxTip, defaultFrom))} incl. tax/tip · 1 ${defaultFrom} = ${fxData.rate >= 10 ? fxData.rate.toFixed(2) : fxData.rate.toFixed(4)} ${defaultTo}
              ${budget.foreignFeePct > 0 && defaultFrom !== defaultTo ? ` (+${budget.foreignFeePct}% card fee)` : ''}
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/8 border border-white/12 text-white/70">
            ${fxData.isManual ? 'Custom Rate' : fxData.isLive ? `Live · ${esc(fxData.updatedDate || 'Today')}` : 'Offline Est.'}
          </span>
        </div>
      </div>
    `;

    fxEl.querySelectorAll('[data-fx-quick-pair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        quickCalcState.fromCur = btn.dataset.fxQuickPair;
        quickCalcState.toCur = homeCur;
        renderSplitAndFxTab(analytics);
      });
    });

    document.getElementById('fxRefreshRatesBtn')?.addEventListener('click', async () => {
      showToast('Refreshing live exchange rates…');
      await refreshExchangeRates(true);
      showToast('Exchange rates updated');
    });

    document.getElementById('fxOpenSettingsBtn')?.addEventListener('click', () => {
      budgetDetailHooks.openCurrencySettingsModal();
    });

    document.getElementById('fxCalcAmount')?.addEventListener('input', (e) => {
      quickCalcState.amount = Math.max(0, Number(e.target.value) || 0);
      renderSplitAndFxTab(analytics);
      const inp = document.getElementById('fxCalcAmount');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    });

    document.getElementById('fxCalcFrom')?.addEventListener('change', (e) => {
      quickCalcState.fromCur = e.target.value;
      renderSplitAndFxTab(analytics);
    });

    document.getElementById('fxCalcTo')?.addEventListener('change', (e) => {
      quickCalcState.toCur = e.target.value;
      renderSplitAndFxTab(analytics);
    });

    document.getElementById('fxSwapBtn')?.addEventListener('click', () => {
      const tmp = quickCalcState.fromCur;
      quickCalcState.fromCur = quickCalcState.toCur;
      quickCalcState.toCur = tmp;
      renderSplitAndFxTab(analytics);
    });

    fxEl.querySelectorAll('[data-fx-tax]').forEach((btn) => {
      btn.addEventListener('click', () => {
        quickCalcState.taxPct = Number(btn.dataset.fxTax) || 0;
        renderSplitAndFxTab(analytics);
      });
    });

    fxEl.querySelectorAll('[data-fx-tip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        quickCalcState.tipPct = Number(btn.dataset.fxTip) || 0;
        renderSplitAndFxTab(analytics);
      });
    });
  }
}

/**
 * Master Budget Renderer
 */
export function renderBudget() {
  const state = appStore.state;
  if (!state) return;
  if (!state.budget || !Array.isArray(state.budget.travelers)) {
    state.budget = normalizeBudgetState(state.budget, null);
  }
  syncTravelerCountsOnBudget(state.budget);

  const analytics = getBudgetAnalytics(state);
  const pillBtn = document.getElementById('budgetCurrencyPillBtn');
  if (pillBtn) {
    const h = getCurrencyMeta(analytics.homeCur, state.budget);
    const tc = analytics.tripCurrencies;
    let label = h.code;
    if (tc.length > 0) {
      const shown = tc.slice(0, 2).join(' · ');
      label = `${h.code} → ${shown}${tc.length > 2 ? ` +${tc.length - 2}` : ''}`;
    }
    pillBtn.innerHTML = `<span>${esc(label)}</span>`;
  }

  renderAutoSuggestBanner(state.budget);
  renderKpiStrip(analytics);
  renderCategorySpendBar(analytics);
  renderBudgetTabChrome(analytics);
  renderExpensesTab(analytics);
  renderTravelersTab(analytics);
  renderSplitAndFxTab(analytics);
  updateBudgetTotals(false);
}
