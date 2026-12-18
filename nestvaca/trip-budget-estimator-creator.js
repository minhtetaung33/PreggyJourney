import {
  ICONS,
  appStore,
  plannerHooks,
  uid,
  esc,
  getAllCategories,
  getCategoryMeta,
  showToast,
  openModal,
  closeModal,
  scheduleCloudSave
} from './trip-planner.js';

import {
  TRAVELER_COLORS,
  TRAVELER_GROUPS,
  TRAVELER_AVATARS,
  getDefaultTravelerAvatar,
  resolveTravelerAvatarKey,
  renderTravelerAvatarHtml,
  VALID_CUSTOM_DECIMALS,
  sanitizeCustomCurrency,
  getAllCurrencies,
  getActiveTripCurrencies,
  getCurrencyMeta,
  getCurrencySymbol,
  formatMoney,
  getSupportedCurrencyOptionsHtml,
  getEffectiveExchangeRate,
  convertToHomeCurrency,
  refreshExchangeRates,
  inferBudgetCategory,
  syncTravelerCountsOnBudget,
  applyAdultEstShare,
  getItemFinalCost,
  getBudgetAnalytics,
  syncBudgetRowBackToSource
} from './trip-budget-estimator.js';

import {
  renderBudget,
  updateBudgetTotals
} from './trip-budget-estimator-detail.js';

/**
 * ============================================================================
 * MODAL 1: ADD / EDIT BUDGET EXPENSE (Unified Categories, Currency, Split & For)
 * ============================================================================
 */
export function openBudgetModal(itemId = null) {
  const state = appStore.state;
  const budget = state.budget;
  const homeCur = budget.homeCurrency || 'USD';
  const activeTripCurs = getActiveTripCurrencies(budget);
  const defaultCur = activeTripCurs[0] || homeCur;
  const allCurrencies = getAllCurrencies(budget);
  const travelers = Array.isArray(budget.travelers) ? budget.travelers : [];
  const adultTravelers = travelers.filter((t) => t.group === 'adult');
  const splitPool = adultTravelers.length > 0 ? adultTravelers : travelers;
  const existing = itemId ? budget.items.find((i) => i.id === itemId) : null;

  let selectedCategory = existing ? inferBudgetCategory(existing) : 'hotel';
  let selectedCurrency = existing?.currency || defaultCur;
  let selectedPaidBy = existing?.paidById || '';
  const initialEntries = existing
    ? (Array.isArray(existing.finalEntries) && existing.finalEntries.length > 0
        ? existing.finalEntries.map((e) => ({
            ...e,
            assigneeIds: [...(e.assigneeIds || [])],
            forTravelerId: e.forTravelerId || ''
          }))
        : (existing.final !== null && existing.final !== '' && !Number.isNaN(Number(existing.final))
            ? [{ id: uid('fe'), detail: 'Final Cost', amount: Number(existing.final), currency: selectedCurrency, assigneeIds: [], forTravelerId: '', paidById: selectedPaidBy }]
            : []))
    : [];
  let modalEntries = initialEntries;

  const allCats = getAllCategories();
  const selectedMeta = allCats[selectedCategory] || getCategoryMeta('stop');
  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all';

  const dropdownItemsHtml = Object.values(allCats).map((meta) => `
    <button
      type="button"
      data-cat-option="${esc(meta.id)}"
      class="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-all duration-150 hover:bg-white/10 cursor-pointer ${selectedCategory === meta.id ? 'bg-sky-500/20 border border-sky-400/35' : 'border border-transparent'}"
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${meta.style}">${ICONS[meta.icon] || ICONS.star}</span>
        <span class="text-xs sm:text-sm font-medium text-white truncate">${esc(meta.label)}</span>
      </div>
      ${meta.isCustom ? `<span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-400/20 text-orange-200">Custom</span>` : ''}
    </button>
  `).join('');

  const splitOptionsHtml = `<option value="" class="bg-slate-900">Split: All Adults</option>` +
    splitPool.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900">Split: ${esc(t.name)} Only</option>`).join('');

  const forOptionsHtml = `<option value="" class="bg-slate-900">For: Any / All</option>` +
    travelers.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900">For: ${esc(t.name)}</option>`).join('');

  const paidByOptionsHtml = `<option value="" class="bg-slate-900">Not tracked</option>` +
    splitPool.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900" ${selectedPaidBy === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');

  const priorityCodes = [homeCur, ...activeTripCurs].filter((c, i, a) => allCurrencies[c] && a.indexOf(c) === i);
  const prioritySet = new Set(priorityCodes);
  const orderedCurrencies = [
    ...priorityCodes.map((c) => allCurrencies[c]),
    ...Object.values(allCurrencies).filter((c) => !prioritySet.has(c.code))
  ];

  openModal({
    title: existing ? 'Edit Budget Expense' : 'Add Budget Expense',
    bodyHtml: `
      <div class="space-y-4">
        <div class="relative space-y-2">
          <div class="flex items-center justify-between gap-2">
            <label class="block text-xs font-semibold text-white/65">Shared Trip Category</label>
            <button id="bQuickNewCatBtn" type="button" class="text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer">+ Manage Categories</button>
          </div>
          <button
            id="bCatTrigger"
            type="button"
            class="w-full flex items-center justify-between gap-3 rounded-2xl border border-white/15 hover:border-sky-400/40 bg-black/45 px-3.5 py-2.5 text-left transition-all cursor-pointer"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span id="bCatIconBadge" class="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${selectedMeta.style}">
                ${ICONS[selectedMeta.icon] || ICONS.wallet}
              </span>
              <div class="min-w-0">
                <div id="bCatTriggerLabel" class="text-sm font-semibold text-white truncate">${esc(selectedMeta.label)}</div>
                <div class="text-[10px] text-white/45">Shared across Schedule, Booki &amp; Budget</div>
              </div>
            </div>
            <span id="bCatChevron" class="text-white/60 transition-transform duration-300 shrink-0">${ICONS.chevronDown}</span>
          </button>

          <div id="bCatMenu" class="hidden rounded-2xl border border-white/20 bg-[#141720]/98 backdrop-blur-2xl p-2 space-y-1 shadow-2xl shadow-black/70 max-h-56 overflow-y-auto animate-slideDown">
            ${dropdownItemsHtml}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold text-white/65 mb-1">Expense Name</label>
            <input id="bLabel" placeholder="e.g. Hotels, Shopping, Food Estimate" class="${inp}" value="${esc(existing ? existing.label : selectedMeta.defaultName)}" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Currency</label>
            <select id="bCurrency" class="${inp} text-xs">${getSupportedCurrencyOptionsHtml(selectedCurrency, { budget })}</select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Estimated Cost</label>
            <input id="bEst" type="number" min="0" step="any" value="${existing ? (Number(existing.estimated) || 0) : 100}" class="${inp} tabular-nums" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Paid By <span class="text-white/40 font-normal">(Optional)</span></label>
            <select id="bPaidBy" class="${inp} text-xs">${paidByOptionsHtml}</select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1">Note <span class="text-white/40 font-normal">(Optional)</span></label>
          <input id="bNote" placeholder="e.g. 3 nights across 2 cities" class="${inp}" value="${esc(existing ? (existing.note || '') : '')}" />
        </div>

        <!-- Itemized Final Details & Splits -->
        <div class="rounded-2xl border border-sky-400/25 bg-sky-500/[0.06] p-3.5 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                <span>${ICONS.receipt}</span>
                <span>Final Detail Breakdown &amp; Splits</span>
              </div>
              <p class="text-[11px] text-white/50 mt-0.5">Choose Split All or an Adult, and optionally tag who it's for (e.g. For: Mylah).</p>
            </div>
            <div class="text-right shrink-0">
              <div class="text-[10px] uppercase tracking-wider text-white/45 font-bold">Final Sum (${esc(homeCur)})</div>
              <div id="bModalFinalSum" class="text-base font-bold bg-gradient-to-r from-orange-300 to-sky-300 bg-clip-text text-transparent tabular-nums">$0.00</div>
            </div>
          </div>

          <div id="bModalEntriesList" class="space-y-1.5 max-h-36 overflow-y-auto pr-0.5"></div>

          <div class="space-y-1.5 pt-1">
            <input id="bNewEntryDetail" type="text" placeholder="${esc(selectedMeta.placeholder)}" class="w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <select id="bNewEntryAssignee" class="rounded-xl border border-white/15 bg-black/45 px-2.5 py-2 text-xs text-white cursor-pointer">${splitOptionsHtml}</select>
              <select id="bNewEntryForTraveler" class="rounded-xl border border-rose-400/25 bg-black/45 px-2.5 py-2 text-xs text-white cursor-pointer">${forOptionsHtml}</select>
            </div>
            <div class="flex items-center gap-1.5">
              <input id="bNewEntryAmount" type="number" min="0" step="any" placeholder="Amount" class="flex-1 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-right text-sky-100 placeholder:text-white/30 focus:outline-none tabular-nums" />
              <select id="bNewEntryCur" class="w-24 rounded-xl border border-white/15 bg-black/45 px-2 py-2 text-xs font-semibold text-white cursor-pointer">
                ${orderedCurrencies.map((c) => `<option value="${esc(c.code)}" class="bg-slate-900" ${c.code === selectedCurrency ? 'selected' : ''}>${esc(c.code)}</option>`).join('')}
              </select>
              <button id="bAddEntryBtn" type="button" class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-sky-500 hover:from-orange-400 hover:to-sky-400 text-white text-xs font-semibold shadow-md cursor-pointer shrink-0">+ Add</button>
            </div>
          </div>
        </div>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: existing ? 'Save Changes' : 'Add Expense',
        variant: 'primary',
        onClick: () => {
          const pendingDetail = document.getElementById('bNewEntryDetail')?.value.trim() || '';
          const pendingAmtRaw = document.getElementById('bNewEntryAmount')?.value.trim() || '';
          const pendingAssignee = document.getElementById('bNewEntryAssignee')?.value || '';
          const pendingFor = document.getElementById('bNewEntryForTraveler')?.value || '';
          const pendingCur = document.getElementById('bNewEntryCur')?.value || selectedCurrency;
          if (pendingAmtRaw !== '') {
            const forTrv = travelers.find((t) => t.id === pendingFor);
            const splitTrv = splitPool.find((t) => t.id === pendingAssignee);
            modalEntries.push({
              id: uid('fe'),
              detail: pendingDetail || (forTrv ? `For ${forTrv.name}` : splitTrv ? `${splitTrv.name}'s share` : 'Receipt'),
              amount: Math.max(0, Number(pendingAmtRaw) || 0),
              currency: pendingCur,
              assigneeIds: pendingAssignee ? [pendingAssignee] : [],
              forTravelerId: pendingFor,
              paidById: document.getElementById('bPaidBy')?.value || ''
            });
          }

          const label = document.getElementById('bLabel')?.value.trim() || '';
          if (!label) return showToast('Please enter an expense name', 'error');

          const currency = document.getElementById('bCurrency')?.value || homeCur;
          const estimated = Math.max(0, Number(document.getElementById('bEst').value) || 0);
          const note = document.getElementById('bNote').value.trim();
          const paidById = document.getElementById('bPaidBy')?.value || '';

          const tempRow = { currency, finalEntries: modalEntries, final: null };
          const computedFinal = modalEntries.length > 0 ? getItemFinalCost(tempRow, budget) : null;

          if (existing) {
            existing.category = selectedCategory;
            existing.label = label;
            existing.currency = currency;
            existing.estimated = estimated;
            existing.final = computedFinal;
            existing.finalEntries = modalEntries;
            existing.note = note;
            existing.paidById = paidById;
            syncBudgetRowBackToSource(existing);
            if (modalEntries.length > 0) appStore.expandedBudgetIds.add(existing.id);
            showToast('Expense updated');
          } else {
            const newId = uid('cost');
            budget.items.push({
              id: newId,
              category: selectedCategory,
              label,
              currency,
              estimated,
              final: computedFinal,
              finalEntries: modalEntries,
              note,
              assigneeIds: [],
              paidById,
              sourceType: 'manual',
              sourceId: '',
              sourceDayId: '',
              sourceBadge: '',
              isExcluded: false
            });
            if (modalEntries.length > 0) appStore.expandedBudgetIds.add(newId);
            showToast('Expense added');
          }

          closeModal();
          renderBudget();
          updateBudgetTotals(true);
          scheduleCloudSave();
        }
      }
    ]
  });

  const triggerBtn = document.getElementById('bCatTrigger');
  const menuEl = document.getElementById('bCatMenu');
  const chevronEl = document.getElementById('bCatChevron');
  const iconBadgeEl = document.getElementById('bCatIconBadge');
  const triggerLabelEl = document.getElementById('bCatTriggerLabel');
  const labelInp = document.getElementById('bLabel');
  const curSel = document.getElementById('bCurrency');
  const entryCurSel = document.getElementById('bNewEntryCur');
  const detailInp = document.getElementById('bNewEntryDetail');
  const amtInp = document.getElementById('bNewEntryAmount');
  const assigneeSel = document.getElementById('bNewEntryAssignee');
  const forSel = document.getElementById('bNewEntryForTraveler');
  const entriesListEl = document.getElementById('bModalEntriesList');
  const finalSumEl = document.getElementById('bModalFinalSum');

  const travelerById = new Map(travelers.map((t) => [t.id, t]));

  function renderModalEntries(animateSum = false) {
    const sumHome = modalEntries.reduce(
      (acc, e) => acc + convertToHomeCurrency(e.amount, e.currency || selectedCurrency, budget),
      0
    );
    finalSumEl.textContent = formatMoney(sumHome, homeCur);
    if (animateSum) {
      finalSumEl.classList.remove('animate-budgetPop');
      void finalSumEl.offsetWidth;
      finalSumEl.classList.add('animate-budgetPop');
    }

    if (modalEntries.length === 0) {
      entriesListEl.innerHTML = `<div class="rounded-xl border border-dashed border-white/10 bg-black/25 px-3 py-2 text-[11px] text-white/40 text-center">No final items added yet — add individual or split costs below.</div>`;
      return;
    }

    entriesListEl.innerHTML = modalEntries.map((entry) => {
      const splitTrv = entry.assigneeIds?.[0] ? travelerById.get(entry.assigneeIds[0]) : null;
      const forTrv = entry.forTravelerId ? travelerById.get(entry.forTravelerId) : null;
      return `
        <div class="flex items-center justify-between gap-2 rounded-xl bg-black/40 border border-white/10 px-3 py-1.5 animate-rowEnter">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <span class="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-orange-400 to-sky-400 shrink-0"></span>
            <span class="text-xs text-white/90 truncate">${esc(entry.detail)}</span>
            ${splitTrv
              ? `<span class="inline-flex items-center gap-1 pl-0.5 pr-1.5 py-0.2 rounded-full border text-[9px] font-bold ${(TRAVELER_COLORS[splitTrv.color] || TRAVELER_COLORS.sky).chip}">${renderTravelerAvatarHtml(splitTrv, { size: 'xs' })}<span>${esc(splitTrv.name)}</span></span>`
              : `<span class="px-1.5 py-0.2 rounded-full bg-white/10 text-[9px] font-semibold text-white/65">Split All</span>`
            }
            ${forTrv ? `<span class="inline-flex items-center gap-1 pl-0.5 pr-1.5 py-0.2 rounded-full border text-[9px] font-bold ${(TRAVELER_COLORS[forTrv.color] || TRAVELER_COLORS.rose).chip}">${renderTravelerAvatarHtml(forTrv, { size: 'xs' })}<span>For: ${esc(forTrv.name)}</span></span>` : ''}
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-xs font-bold text-sky-200 tabular-nums">${esc(formatMoney(entry.amount, entry.currency || selectedCurrency))}</span>
            <button type="button" data-modal-del-entry="${esc(entry.id)}" class="p-1 rounded-lg text-white/45 hover:text-rose-300 hover:bg-rose-500/20 cursor-pointer">${ICONS.close}</button>
          </div>
        </div>
      `;
    }).join('');

    entriesListEl.querySelectorAll('[data-modal-del-entry]').forEach((delBtn) => {
      delBtn.addEventListener('click', () => {
        modalEntries = modalEntries.filter((e) => e.id !== delBtn.dataset.modalDelEntry);
        renderModalEntries(true);
      });
    });
  }

  const addModalEntry = () => {
    const amtRaw = amtInp.value.trim();
    if (amtRaw === '') return showToast('Enter an amount first', 'error');
    const assigneeId = assigneeSel?.value || '';
    const forTravelerId = forSel?.value || '';
    const forTrv = travelers.find((t) => t.id === forTravelerId);
    const splitTrv = splitPool.find((t) => t.id === assigneeId);
    const detail = detailInp.value.trim() || (forTrv ? `For ${forTrv.name}` : splitTrv ? `${splitTrv.name}'s share` : 'Receipt');
    modalEntries.push({
      id: uid('fe'),
      detail,
      amount: Math.max(0, Number(amtRaw) || 0),
      currency: entryCurSel?.value || selectedCurrency,
      assigneeIds: assigneeId ? [assigneeId] : [],
      forTravelerId,
      paidById: document.getElementById('bPaidBy')?.value || ''
    });
    detailInp.value = '';
    amtInp.value = '';
    detailInp.focus();
    renderModalEntries(true);
  };

  document.getElementById('bAddEntryBtn')?.addEventListener('click', addModalEntry);
  amtInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addModalEntry();
    }
  });

  curSel?.addEventListener('change', () => {
    selectedCurrency = curSel.value;
    if (entryCurSel) entryCurSel.value = selectedCurrency;
    renderModalEntries(false);
  });

  triggerBtn?.addEventListener('click', () => {
    const isHidden = menuEl.classList.contains('hidden');
    menuEl.classList.toggle('hidden');
    chevronEl.classList.toggle('rotate-180', isHidden);
  });

  menuEl?.querySelectorAll('[data-cat-option]').forEach((optBtn) => {
    optBtn.addEventListener('click', () => {
      selectedCategory = optBtn.dataset.catOption;
      const meta = allCats[selectedCategory] || getCategoryMeta('stop');
      iconBadgeEl.className = `w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 animate-budgetPop ${meta.style}`;
      iconBadgeEl.innerHTML = ICONS[meta.icon] || ICONS.star;
      triggerLabelEl.textContent = meta.label;
      detailInp.placeholder = meta.placeholder;

      if (!existing) {
        labelInp.value = meta.defaultName || meta.label;
      }

      menuEl.classList.add('hidden');
      chevronEl.classList.remove('rotate-180');
    });
  });

  document.getElementById('bQuickNewCatBtn')?.addEventListener('click', () => {
    plannerHooks.openCustomCategoriesModal({ type: 'budget', itemId });
  });

  renderModalEntries(false);
}

/**
 * ============================================================================
 * MODAL 2: ADD / EDIT TRAVELER PROFILE (Cute Avatar Picker + Badge Color + Auto Est. Share)
 * ============================================================================
 */
export function openTravelerModal(travelerId = null, defaultGroup = 'adult') {
  const budget = appStore.state.budget;
  if (!Array.isArray(budget.travelers)) budget.travelers = [];
  const existing = travelerId ? budget.travelers.find((t) => t.id === travelerId) : null;
  const homeCur = budget.homeCurrency || 'USD';
  const curSym = getCurrencySymbol(homeCur, budget);
  const curDecimals = getCurrencyMeta(homeCur, budget).decimals;

  const analytics = getBudgetAnalytics(appStore.state);
  const existingSplit = existing ? (analytics.travelerSplits || []).find((s) => s.traveler.id === existing.id) : null;
  const autoShareHint = existingSplit
    ? Number(existingSplit.totalShare || 0).toFixed(curDecimals)
    : Number(analytics.perPersonAvgHome || 0).toFixed(curDecimals);

  let selectedGroup = existing?.group || defaultGroup || 'adult';
  let selectedColor = existing?.color || Object.keys(TRAVELER_COLORS)[budget.travelers.length % 6];
  let selectedAvatar = existing
    ? resolveTravelerAvatarKey(existing)
    : getDefaultTravelerAvatar(selectedGroup, budget.travelers.length);
  let userPickedAvatar = Boolean(existing?.avatar);

  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all';
  const initEstShare = (selectedGroup === 'adult' && existing?.estShare !== null && existing?.estShare !== '' && existing?.estShare !== undefined && Number.isFinite(Number(existing.estShare)))
    ? Number(existing.estShare)
    : '';

  const renderPreviewInner = (nameVal) => {
    const grpMeta = TRAVELER_GROUPS[selectedGroup] || TRAVELER_GROUPS.adult;
    const avatarMeta = TRAVELER_AVATARS[selectedAvatar] || TRAVELER_AVATARS.bear;
    const colorMeta = TRAVELER_COLORS[selectedColor] || TRAVELER_COLORS.sky;
    return `
      ${renderTravelerAvatarHtml({ name: nameVal || avatarMeta.label, color: selectedColor, avatar: selectedAvatar, group: selectedGroup }, { size: 'xl' })}
      <div class="min-w-0 flex-1">
        <div class="text-sm sm:text-base font-bold text-white truncate">${esc(nameVal || 'New Traveler')}</div>
        <div class="flex flex-wrap items-center gap-1.5 mt-1">
          <span class="px-2 py-0.2 rounded-full border text-[10px] font-bold ${grpMeta.badge}">${esc(grpMeta.label)} · ${esc(grpMeta.sub)}</span>
          <span class="px-2 py-0.2 rounded-full border text-[10px] font-semibold ${colorMeta.chip}">${esc(avatarMeta.label)}</span>
        </div>
      </div>
    `;
  };

  openModal({
    title: existing ? `Edit Traveler · ${existing.name}` : 'Add Traveler Profile',
    bodyHtml: `
      <div class="space-y-4">
        <!-- Live Cute Avatar + Badge Color Preview -->
        <div id="tLivePreview" class="rounded-2xl bg-gradient-to-r from-white/[0.06] via-sky-500/[0.08] to-orange-500/[0.07] border border-white/15 p-3.5 flex items-center gap-3.5">
          ${renderPreviewInner(existing?.name || '')}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Traveler Name</label>
            <input id="tName" placeholder="e.g. Min, Aki, Mylah" class="${inp}" value="${esc(existing?.name || '')}" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Age Group</label>
            <div class="grid grid-cols-3 gap-1.5">
              ${Object.entries(TRAVELER_GROUPS).map(([k, g]) => `
                <button type="button" data-trv-group="${k}" class="py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                  selectedGroup === k ? `${g.badge} ring-1 ring-white/50` : 'bg-black/35 border-white/10 text-white/60 hover:text-white'
                }">${esc(g.label)}</button>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Cute Avatar Picker Grid -->
        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1.5">Choose Cute Avatar</label>
          <div id="tAvatarGrid" class="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
            ${Object.values(TRAVELER_AVATARS).map((av) => {
              const active = av.key === selectedAvatar;
              return `
                <button
                  type="button"
                  data-trv-avatar="${esc(av.key)}"
                  title="${esc(av.label)}"
                  class="flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-sky-500/22 border-sky-300/70 ring-1 ring-white/55 shadow-md scale-[1.04]'
                      : 'bg-black/35 border-white/10 hover:bg-white/10 hover:border-white/25'
                  }"
                >
                  <span class="w-9 h-9 rounded-xl bg-gradient-to-br ${(TRAVELER_COLORS[selectedColor] || TRAVELER_COLORS.sky).avatar} p-[2px] flex items-center justify-center shadow-sm">${av.svg}</span>
                  <span class="text-[9px] font-semibold text-white/80 truncate max-w-full">${esc(av.label.split(' ')[1] || av.label)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Badge Color Picker -->
        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1.5">Badge Color (Frames Avatar &amp; Split Chips)</label>
          <div class="flex flex-wrap gap-2">
            ${Object.entries(TRAVELER_COLORS).map(([k, c]) => `
              <button type="button" data-trv-color="${k}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-all ${c.chip} ${
                selectedColor === k ? 'ring-2 ring-white scale-105' : 'opacity-65 hover:opacity-100'
              }">
                <span class="w-2.5 h-2.5 rounded-full bg-gradient-to-br ${c.avatar}"></span>
                <span>${esc(c.label)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div id="tAddressWrap" class="${selectedGroup === 'adult' ? 'sm:col-span-2' : 'sm:col-span-3'}">
            <label class="block text-xs font-semibold text-white/65 mb-1">Address <span class="text-white/40 font-normal">(Pickup, Home or Hotel)</span></label>
            <input id="tAddress" placeholder="e.g. 123 Main St, La Puente, CA" class="${inp}" value="${esc(existing?.address || '')}" />
          </div>
          <div id="tEstShareWrap" class="${selectedGroup === 'adult' ? '' : 'hidden'}">
            <label class="block text-xs font-semibold text-sky-300/90 mb-1">Est. Share (${esc(homeCur)})</label>
            <div class="relative">
              <span class="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-sky-300/75">${esc(curSym)}</span>
              <input id="tEstShare" type="number" inputmode="decimal" min="0" step="any" placeholder="${esc(autoShareHint)}" value="${initEstShare}" class="${inp} pl-7 text-right tabular-nums border-sky-400/30" />
            </div>
            <p class="text-[10px] text-white/45 mt-1 leading-tight">Other adult(s) auto-receive the remaining balance.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Dietary / Allergy Notes</label>
            <input id="tDietary" placeholder="e.g. Vegetarian, No shellfish, Baby formula" class="${inp}" value="${esc(existing?.dietary || '')}" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Room, Seat &amp; Gear Needs</label>
            <input id="tGear" placeholder="e.g. Window seat, Car seat, Crib, High chair" class="${inp}" value="${esc(existing?.gearNeeds || '')}" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1">Airline / Loyalty / Travel Perks</label>
          <input id="tLoyalty" placeholder="e.g. TSA PreCheck, Delta SkyMiles, Marriott Gold" class="${inp}" value="${esc(existing?.loyalty || '')}" />
        </div>

        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1">Other Important Trip Notes</label>
          <textarea id="tNotes" rows="2" placeholder="e.g. Emergency contact name, medication reminders (avoid sensitive ID numbers)" class="${inp}">${esc(existing?.notes || '')}</textarea>
        </div>

        <label class="flex items-center gap-2.5 cursor-pointer select-none">
          <input id="tDocReady" type="checkbox" ${existing?.docReady ? 'checked' : ''} class="w-4 h-4 rounded accent-emerald-400 cursor-pointer" />
          <span class="text-xs font-medium text-emerald-200">ID / Passport &amp; travel documents verified ready</span>
        </label>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: existing ? 'Save Traveler' : 'Add Traveler',
        variant: 'primary',
        onClick: () => {
          const name = document.getElementById('tName').value.trim();
          if (!name) return showToast('Please enter a traveler name', 'error');

          const isAdult = selectedGroup === 'adult';
          const estShareRaw = document.getElementById('tEstShare')?.value.trim() || '';
          const estShare = (isAdult && estShareRaw !== '' && Number.isFinite(Number(estShareRaw)))
            ? Math.max(0, Number(estShareRaw))
            : null;

          const payload = {
            id: existing ? existing.id : uid('trv'),
            name,
            group: selectedGroup,
            color: selectedColor,
            avatar: selectedAvatar,
            address: document.getElementById('tAddress').value.trim(),
            estShare: null,
            dietary: document.getElementById('tDietary').value.trim(),
            gearNeeds: document.getElementById('tGear').value.trim(),
            loyalty: document.getElementById('tLoyalty').value.trim(),
            notes: document.getElementById('tNotes').value.trim(),
            docReady: Boolean(document.getElementById('tDocReady').checked)
          };

          if (existing) {
            Object.assign(existing, payload);
            showToast(`Updated ${name}`);
          } else {
            budget.travelers.push(payload);
            showToast(`Added ${name} to trip`);
          }

          if (isAdult) {
            applyAdultEstShare(budget, payload.id, estShare);
          }

          syncTravelerCountsOnBudget(budget);
          closeModal();
          renderBudget();
          scheduleCloudSave();
        }
      }
    ]
  });

  const nameInp = document.getElementById('tName');
  const livePreviewEl = document.getElementById('tLivePreview');
  const estShareWrap = document.getElementById('tEstShareWrap');
  const addrWrap = document.getElementById('tAddressWrap');

  const refreshTravelerPreviewAndAvatars = () => {
    if (livePreviewEl) {
      livePreviewEl.innerHTML = renderPreviewInner(nameInp?.value.trim() || '');
    }
    const colorGrad = (TRAVELER_COLORS[selectedColor] || TRAVELER_COLORS.sky).avatar;
    document.querySelectorAll('[data-trv-avatar]').forEach((b) => {
      const k = b.dataset.trvAvatar;
      const active = k === selectedAvatar;
      b.className = `flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer ${
        active
          ? 'bg-sky-500/22 border-sky-300/70 ring-1 ring-white/55 shadow-md scale-[1.04]'
          : 'bg-black/35 border-white/10 hover:bg-white/10 hover:border-white/25'
      }`;
      const badgeSpan = b.querySelector('span');
      if (badgeSpan) {
        badgeSpan.className = `w-9 h-9 rounded-xl bg-gradient-to-br ${colorGrad} p-[2px] flex items-center justify-center shadow-sm`;
      }
    });
  };

  nameInp?.addEventListener('input', refreshTravelerPreviewAndAvatars);

  document.querySelectorAll('[data-trv-avatar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedAvatar = btn.dataset.trvAvatar;
      userPickedAvatar = true;
      refreshTravelerPreviewAndAvatars();
    });
  });

  document.querySelectorAll('[data-trv-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedGroup = btn.dataset.trvGroup;
      const isAdult = selectedGroup === 'adult';
      if (!existing && !userPickedAvatar) {
        selectedAvatar = getDefaultTravelerAvatar(selectedGroup, budget.travelers.length);
      }
      estShareWrap?.classList.toggle('hidden', !isAdult);
      if (addrWrap) {
        addrWrap.classList.toggle('sm:col-span-2', isAdult);
        addrWrap.classList.toggle('sm:col-span-3', !isAdult);
      }
      document.querySelectorAll('[data-trv-group]').forEach((b) => {
        const k = b.dataset.trvGroup;
        const active = k === selectedGroup;
        b.className = `py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
          active ? `${TRAVELER_GROUPS[k].badge} ring-1 ring-white/50` : 'bg-black/35 border-white/10 text-white/60 hover:text-white'
        }`;
      });
      refreshTravelerPreviewAndAvatars();
    });
  });

  document.querySelectorAll('[data-trv-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedColor = btn.dataset.trvColor;
      document.querySelectorAll('[data-trv-color]').forEach((b) => {
        const k = b.dataset.trvColor;
        const active = k === selectedColor;
        b.className = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-all ${TRAVELER_COLORS[k].chip} ${
          active ? 'ring-2 ring-white scale-105' : 'opacity-65 hover:opacity-100'
        }`;
      });
      refreshTravelerPreviewAndAvatars();
    });
  });

  setTimeout(() => nameInp?.focus(), 100);
}

/**
 * ============================================================================
 * MODAL 3: MULTI-COUNTRY CURRENCY SETTINGS + ADD / MANAGE CUSTOM CURRENCIES
 * ============================================================================
 */
export function openCurrencySettingsModal() {
  const budget = appStore.state.budget;
  if (!Array.isArray(budget.customCurrencies)) budget.customCurrencies = [];
  const fieldCls = 'w-full h-10 rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all';
  const compactFieldCls = 'w-full h-[38px] rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all';

  let draftHomeCur = budget.homeCurrency || 'USD';
  let draftTripCurrencies = [...getActiveTripCurrencies(budget)];
  let draftManualRates = { ...(budget.manualRates || {}) };
  let draftFeePct = Number(budget.foreignFeePct) || 0;

  const syncDraftFromDom = () => {
    const homeEl = document.getElementById('fxHomeCur');
    const feeEl = document.getElementById('fxFeePct');
    if (homeEl?.value) {
      draftHomeCur = homeEl.value;
      draftTripCurrencies = draftTripCurrencies.filter((c) => c !== draftHomeCur);
    }
    if (feeEl) {
      draftFeePct = Math.max(0, Math.min(15, Number(feeEl.value) || 0));
    }
    document.querySelectorAll('[data-trip-cur-rate]').forEach((rateInp) => {
      const code = rateInp.dataset.tripCurRate;
      const val = rateInp.value.trim();
      if (val !== '' && Number(val) > 0) draftManualRates[code] = Number(val);
      else delete draftManualRates[code];
    });
  };

  const renderModal = () => {
    const allCurrencies = getAllCurrencies(budget);
    const availableToAdd = Object.values(allCurrencies).filter(
      (c) => c.code !== draftHomeCur && !draftTripCurrencies.includes(c.code)
    );

    const activeTripRowsHtml = draftTripCurrencies.length === 0
      ? `<div class="rounded-xl border border-dashed border-white/12 bg-black/25 px-3 py-3 text-center text-[11px] text-white/45">No destination currencies added yet. Add 1 or more countries below for multi-country trips.</div>`
      : draftTripCurrencies.map((code) => {
          const meta = getCurrencyMeta(code, budget);
          const liveRateInfo = getEffectiveExchangeRate(draftHomeCur, code, {
            ...budget,
            homeCurrency: draftHomeCur,
            manualRates: {},
            manualRate: null
          });
          const lockedVal = draftManualRates[code] || '';
          return `
            <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-xl bg-black/45 border border-white/12 px-3 py-2">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>${esc(meta.code)}</span>
                  <span class="text-sky-300">(${esc(meta.symbol.trim())})</span>
                  <span class="font-normal text-white/65 truncate">— ${esc(meta.name)}</span>
                </div>
                <div class="text-[10px] text-white/45 tabular-nums">
                  Live: 1 ${esc(draftHomeCur)} = ${liveRateInfo.rate >= 10 ? liveRateInfo.rate.toFixed(2) : liveRateInfo.rate.toFixed(4)} ${esc(code)}
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <input
                  type="number"
                  step="any"
                  min="0"
                  data-trip-cur-rate="${esc(code)}"
                  value="${lockedVal}"
                  placeholder="Lock rate"
                  title="Optional: lock your exact cash/card exchange rate for ${esc(code)} per 1 ${esc(draftHomeCur)}"
                  class="w-24 h-8 rounded-lg border border-white/15 bg-black/50 px-2 text-[11px] text-right text-sky-100 placeholder:text-white/30 tabular-nums focus:outline-none focus:ring-1 focus:ring-sky-400/50"
                />
                <button
                  type="button"
                  data-remove-trip-cur="${esc(code)}"
                  title="Remove ${esc(code)} from trip"
                  class="w-8 h-8 rounded-lg flex items-center justify-center text-white/45 hover:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >${ICONS.close}</button>
              </div>
            </div>
          `;
        }).join('');

    const customListHtml = budget.customCurrencies.length === 0
      ? `<p class="text-[11px] text-white/45 leading-relaxed">No custom currencies added yet. Add any world or custom currency above (e.g. MMK, MYR, IDR, KWD).</p>`
      : budget.customCurrencies.map((c) => `
          <div class="flex items-center justify-between gap-2 rounded-xl bg-black/40 border border-white/10 px-3 py-2">
            <div class="min-w-0">
              <div class="text-xs font-bold text-white flex items-center gap-1.5">
                <span>${esc(c.code)}</span>
                <span class="text-sky-300">(${esc(c.symbol.trim())})</span>
                <span class="font-normal text-white/70 truncate">— ${esc(c.name)}</span>
              </div>
              <div class="text-[10px] text-white/50 tabular-nums">
                ${c.ratePerHome ? `Custom rate: 1 ${esc(draftHomeCur)} = ${c.ratePerHome} ${esc(c.code)}` : 'Auto live FX rate (if ISO code)'}
                · ${c.decimals} decimal${c.decimals === 1 ? '' : 's'}
              </div>
            </div>
            <button type="button" data-del-custom-cur="${esc(c.code)}" title="Delete custom currency" class="p-1.5 rounded-lg text-white/45 hover:text-rose-300 hover:bg-rose-500/20 cursor-pointer shrink-0">
              ${ICONS.trash}
            </button>
          </div>
        `).join('');

    const feePresets = [0, 1, 2.5, 3];

    openModal({
      title: 'Currency & Multi-Country FX Settings',
      bodyHtml: `
        <div class="space-y-4">
          <!-- Section 1: Home Currency & Foreign Card Fee (Clean Aligned Stacked Card) -->
          <div class="rounded-2xl bg-black/35 border border-white/14 p-3.5 space-y-3.5">
            <div>
              <label for="fxHomeCur" class="block text-xs font-bold text-white/85 mb-1.5">Home Currency <span class="font-normal text-white/45">(Main Totals)</span></label>
              <select id="fxHomeCur" class="${fieldCls} font-semibold cursor-pointer">
                ${getSupportedCurrencyOptionsHtml(draftHomeCur, { budget, groupTripFirst: false })}
              </select>
            </div>

            <div class="pt-3 border-t border-white/10">
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <label for="fxFeePct" class="text-xs font-bold text-white/85">Foreign Card Fee</label>
                <span class="text-[10px] text-white/45">Applied to foreign-currency items</span>
              </div>
              <div class="grid grid-cols-12 gap-2 items-center">
                <div class="col-span-4 relative">
                  <input
                    id="fxFeePct"
                    type="number"
                    inputmode="decimal"
                    step="0.5"
                    min="0"
                    max="15"
                    value="${draftFeePct}"
                    class="${fieldCls} pr-7 text-right font-bold tabular-nums"
                  />
                  <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-white/45">%</span>
                </div>
                <div class="col-span-8 grid grid-cols-4 gap-1.5">
                  ${feePresets.map((f) => {
                    const isActive = Math.abs(Number(draftFeePct) - f) < 0.001;
                    return `
                      <button
                        type="button"
                        data-quick-fee="${f}"
                        class="h-10 rounded-xl border text-xs font-semibold tabular-nums transition-all cursor-pointer ${
                          isActive
                            ? 'bg-sky-500/25 border-sky-400/60 text-sky-100 shadow-sm'
                            : 'bg-white/[0.06] hover:bg-white/15 border-white/12 text-white/75 hover:text-white'
                        }"
                      >${f}%</button>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>

          <!-- Section 2: Multiple Destination / Trip Currencies -->
          <div class="rounded-2xl bg-black/35 border border-white/14 p-3.5 space-y-3">
            <div>
              <div class="text-xs font-bold text-sky-200">Destination / Trip Currencies (${draftTripCurrencies.length})</div>
              <p class="text-[11px] text-white/50 mt-0.5">Add multiple currencies when visiting more than one country in one trip.</p>
            </div>

            <div class="flex items-center gap-2">
              <select id="fxAddTripCurSelect" class="${compactFieldCls} flex-1 cursor-pointer">
                ${availableToAdd.length === 0
                  ? `<option value="" class="bg-slate-900">All listed currencies added</option>`
                  : `<option value="" class="bg-slate-900">Select a country currency to add…</option>` +
                    availableToAdd.map((c) => `<option value="${esc(c.code)}" class="bg-slate-900">${esc(c.code)} (${esc(c.symbol.trim())}) — ${esc(c.name)}${c.isCustom ? ' ★' : ''}</option>`).join('')
                }
              </select>
              <button id="fxAddTripCurBtn" type="button" class="h-[38px] px-4 rounded-xl bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/45 text-xs font-semibold text-white cursor-pointer shrink-0 transition-all">
                + Add
              </button>
            </div>

            <div class="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
              ${activeTripRowsHtml}
            </div>
          </div>

          <!-- Section 3: Add New / Custom Currency Builder -->
          <div class="rounded-2xl border border-sky-400/25 bg-sky-500/[0.06] p-3.5 space-y-3">
            <div>
              <div class="text-xs font-bold text-sky-200 flex items-center gap-1.5">
                <span>${ICONS.currency}</span>
                <span>Add New / Custom Currency</span>
              </div>
              <p class="text-[11px] text-white/50 mt-0.5">Add any missing world currency (auto-fetches live rate) or set your own custom exchange rate.</p>
            </div>

            <div class="grid grid-cols-12 gap-2">
              <div class="col-span-6 sm:col-span-3">
                <label for="newCurCode" class="block text-[10px] font-semibold text-white/60 mb-1">Code</label>
                <input id="newCurCode" maxlength="6" placeholder="MMK" class="${compactFieldCls} uppercase font-bold" />
              </div>
              <div class="col-span-6 sm:col-span-3">
                <label for="newCurSymbol" class="block text-[10px] font-semibold text-white/60 mb-1">Symbol</label>
                <input id="newCurSymbol" maxlength="6" placeholder="K, RM" class="${compactFieldCls}" />
              </div>
              <div class="col-span-12 sm:col-span-6">
                <label for="newCurName" class="block text-[10px] font-semibold text-white/60 mb-1">Currency Name</label>
                <input id="newCurName" placeholder="e.g. Myanmar Kyat, Ringgit" class="${compactFieldCls}" />
              </div>
            </div>

            <div class="grid grid-cols-12 gap-2 items-end">
              <div class="col-span-12 sm:col-span-5">
                <label for="newCurRate" class="block text-[10px] font-semibold text-white/60 mb-1">Rate per 1 ${esc(draftHomeCur)} <span class="text-white/40 font-normal">(Optional)</span></label>
                <input id="newCurRate" type="number" step="any" min="0" placeholder="Leave blank for live FX" class="${compactFieldCls} tabular-nums" />
              </div>
              <div class="col-span-7 sm:col-span-4">
                <label for="newCurDecimals" class="block text-[10px] font-semibold text-white/60 mb-1">Decimals</label>
                <select id="newCurDecimals" class="${compactFieldCls} cursor-pointer">
                  <option value="0" class="bg-slate-900">0 (Whole)</option>
                  <option value="2" class="bg-slate-900" selected>2 (0.00)</option>
                  <option value="3" class="bg-slate-900">3 (0.000)</option>
                  <option value="4" class="bg-slate-900">4 (0.0000)</option>
                </select>
              </div>
              <div class="col-span-5 sm:col-span-3">
                <button id="addCustomCurBtn" type="button" class="w-full h-[38px] px-3 rounded-xl bg-gradient-to-r from-orange-500 to-sky-500 hover:from-orange-400 hover:to-sky-400 text-white text-xs font-semibold shadow-md cursor-pointer transition-all">
                  + Add
                </button>
              </div>
            </div>

            <div class="space-y-1.5 pt-1">${customListHtml}</div>
          </div>
        </div>
      `,
      footerButtons: [
        { label: 'Cancel', onClick: closeModal },
        {
          label: 'Save Currency Settings',
          variant: 'primary',
          onClick: async () => {
            syncDraftFromDom();

            const pendingPick = document.getElementById('fxAddTripCurSelect')?.value || '';
            if (pendingPick && pendingPick !== draftHomeCur && !draftTripCurrencies.includes(pendingPick)) {
              draftTripCurrencies.push(pendingPick);
            }

            budget.homeCurrency = draftHomeCur;
            budget.tripCurrencies = draftTripCurrencies.filter((c) => c !== draftHomeCur);
            budget.tripCurrency = budget.tripCurrencies[0] || '';
            budget.manualRates = { ...draftManualRates };
            budget.manualRate = (budget.tripCurrency && budget.manualRates[budget.tripCurrency]) || null;
            budget.foreignFeePct = draftFeePct;

            closeModal();
            renderBudget();
            scheduleCloudSave();
            await refreshExchangeRates(true);
            showToast(
              budget.tripCurrencies.length > 0
                ? `Currencies saved: ${budget.homeCurrency} → ${budget.tripCurrencies.join(', ')}`
                : `Home currency set to ${budget.homeCurrency}`
            );
          }
        }
      ]
    });

    const refreshFeePresetHighlights = (currentFee) => {
      document.querySelectorAll('[data-quick-fee]').forEach((b) => {
        const val = Number(b.dataset.quickFee);
        const active = Math.abs(currentFee - val) < 0.001;
        b.className = `h-10 rounded-xl border text-xs font-semibold tabular-nums transition-all cursor-pointer ${
          active
            ? 'bg-sky-500/25 border-sky-400/60 text-sky-100 shadow-sm'
            : 'bg-white/[0.06] hover:bg-white/15 border-white/12 text-white/75 hover:text-white'
        }`;
      });
    };

    document.getElementById('fxHomeCur')?.addEventListener('change', () => {
      syncDraftFromDom();
      renderModal();
    });

    document.getElementById('fxFeePct')?.addEventListener('input', (e) => {
      draftFeePct = Math.max(0, Math.min(15, Number(e.target.value) || 0));
      refreshFeePresetHighlights(draftFeePct);
    });

    document.querySelectorAll('[data-quick-fee]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.quickFee) || 0;
        const inpEl = document.getElementById('fxFeePct');
        if (inpEl) inpEl.value = val;
        draftFeePct = val;
        refreshFeePresetHighlights(val);
      });
    });

    document.getElementById('fxAddTripCurBtn')?.addEventListener('click', () => {
      syncDraftFromDom();
      const picked = document.getElementById('fxAddTripCurSelect')?.value || '';
      if (!picked) return showToast('Select a currency to add', 'error');
      if (!draftTripCurrencies.includes(picked) && picked !== draftHomeCur) {
        draftTripCurrencies.push(picked);
      }
      renderModal();
    });

    document.querySelectorAll('[data-remove-trip-cur]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDraftFromDom();
        const rem = btn.dataset.removeTripCur;
        draftTripCurrencies = draftTripCurrencies.filter((c) => c !== rem);
        delete draftManualRates[rem];
        renderModal();
      });
    });

    document.getElementById('addCustomCurBtn')?.addEventListener('click', async () => {
      syncDraftFromDom();
      const code = String(document.getElementById('newCurCode')?.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (code.length < 2) {
        return showToast('Enter a currency code (e.g. MMK, MYR, IDR)', 'error');
      }
      const symbol = document.getElementById('newCurSymbol')?.value.trim() || code;
      const name = document.getElementById('newCurName')?.value.trim() || `${code} Currency`;
      const rawDec = Number(document.getElementById('newCurDecimals')?.value);
      const decimals = VALID_CUSTOM_DECIMALS.includes(rawDec) ? rawDec : 2;
      const rateRaw = document.getElementById('newCurRate')?.value.trim() || '';
      const ratePerHome = rateRaw !== '' && Number(rateRaw) > 0 ? Number(rateRaw) : null;

      const sanitized = sanitizeCustomCurrency({ code, symbol, name, decimals, ratePerHome });
      if (!sanitized) return showToast('Invalid currency code', 'error');

      budget.customCurrencies = budget.customCurrencies.filter((c) => c.code !== sanitized.code);
      budget.customCurrencies.push(sanitized);

      if (sanitized.code !== draftHomeCur && !draftTripCurrencies.includes(sanitized.code)) {
        draftTripCurrencies.push(sanitized.code);
      }
      if (sanitized.ratePerHome) {
        draftManualRates[sanitized.code] = sanitized.ratePerHome;
      }

      scheduleCloudSave();
      await refreshExchangeRates(false);
      showToast(`Added currency ${sanitized.code} (${sanitized.name})`);
      renderModal();
    });

    document.querySelectorAll('[data-del-custom-cur]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDraftFromDom();
        const delCode = btn.dataset.delCustomCur;
        budget.customCurrencies = budget.customCurrencies.filter((c) => c.code !== delCode);
        draftTripCurrencies = draftTripCurrencies.filter((c) => c !== delCode);
        delete draftManualRates[delCode];
        if (draftHomeCur === delCode) draftHomeCur = 'USD';
        if (budget.tripCurrency === delCode) budget.tripCurrency = draftTripCurrencies[0] || '';
        budget.tripCurrencies = [...draftTripCurrencies];
        scheduleCloudSave();
        renderBudget();
        showToast(`Removed currency ${delCode}`);
        renderModal();
      });
    });
  };

  renderModal();
}