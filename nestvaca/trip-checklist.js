import {
  ICONS,
  appStore,
  uid,
  esc,
  showToast,
  openModal,
  closeModal,
  openConfirmDeleteModal,
  scheduleCloudSave,
  renderHero
} from './trip-planner.js';

import {
  TRAVELER_COLORS,
  renderTravelerAvatarHtml
} from './trip-budget-estimator.js';

/**
 * ============================================================================
 * CHECKLIST VISUAL THEMES, ICON OPTIONS & READY-MADE PACKING TEMPLATES (NO AI)
 * ============================================================================
 */
export const CHECKLIST_THEMES = {
  sky: {
    label: 'Sky',
    badge: 'bg-gradient-to-br from-sky-500/25 to-cyan-500/20 border-sky-400/40 text-sky-200',
    accent: 'bg-gradient-to-r from-sky-400 via-cyan-300 to-transparent',
    bar: 'from-sky-400 to-cyan-300',
    dot: 'bg-sky-400'
  },
  orange: {
    label: 'Sunset',
    badge: 'bg-gradient-to-br from-orange-500/25 to-amber-500/20 border-orange-400/40 text-orange-200',
    accent: 'bg-gradient-to-r from-orange-400 via-amber-300 to-transparent',
    bar: 'from-orange-400 to-amber-300',
    dot: 'bg-orange-400'
  },
  emerald: {
    label: 'Mint',
    badge: 'bg-gradient-to-br from-emerald-500/25 to-teal-500/20 border-emerald-400/40 text-emerald-200',
    accent: 'bg-gradient-to-r from-emerald-400 via-teal-300 to-transparent',
    bar: 'from-emerald-400 to-teal-300',
    dot: 'bg-emerald-400'
  },
  rose: {
    label: 'Rose',
    badge: 'bg-gradient-to-br from-rose-500/25 to-pink-500/20 border-rose-400/40 text-rose-200',
    accent: 'bg-gradient-to-r from-rose-400 via-pink-300 to-transparent',
    bar: 'from-rose-400 to-pink-300',
    dot: 'bg-rose-400'
  },
  violet: {
    label: 'Violet',
    badge: 'bg-gradient-to-br from-violet-500/25 to-fuchsia-500/20 border-violet-400/40 text-violet-200',
    accent: 'bg-gradient-to-r from-violet-400 via-fuchsia-300 to-transparent',
    bar: 'from-violet-400 to-fuchsia-300',
    dot: 'bg-violet-400'
  },
  amber: {
    label: 'Gold',
    badge: 'bg-gradient-to-br from-amber-500/25 to-yellow-500/20 border-amber-400/40 text-amber-200',
    accent: 'bg-gradient-to-r from-amber-400 via-yellow-300 to-transparent',
    bar: 'from-amber-400 to-yellow-300',
    dot: 'bg-amber-400'
  }
};

export const CHECKLIST_ICON_OPTIONS = [
  { key: 'suitcase', label: 'Packing' },
  { key: 'ticket', label: 'Bookings' },
  { key: 'baby', label: 'Baby / Kids' },
  { key: 'drive', label: 'Road Trip' },
  { key: 'plane', label: 'Flight' },
  { key: 'snowflake', label: 'Cold / Snow' },
  { key: 'sun', label: 'Beach / Sun' },
  { key: 'medkit', label: 'Health / Kit' },
  { key: 'camera', label: 'Tech / Photo' },
  { key: 'bag', label: 'Shopping' },
  { key: 'heart', label: 'Family' },
  { key: 'checklist', label: 'General' }
];

export const CHECKLIST_TEMPLATES = [
  {
    id: 'tpl-docs',
    title: 'Documents & Wallet',
    icon: 'ticket',
    theme: 'orange',
    desc: 'IDs, boarding passes, insurance & backup copies',
    items: [
      { text: 'Driver license / Passports', priority: true },
      { text: 'Saved hotel & ticket confirmations offline', priority: true },
      { text: 'Credit / debit cards & small local cash', priority: false },
      { text: 'Health & travel insurance card', priority: false },
      { text: 'Emergency contact info saved on phone', priority: false }
    ]
  },
  {
    id: 'tpl-baby',
    title: 'Baby & Toddler Bag',
    icon: 'baby',
    theme: 'rose',
    desc: 'Diapers, feeding gear, stroller & comfort items',
    items: [
      { text: 'Diapers, wipes & changing mat', priority: true },
      { text: 'Bottles, formula / milk & snacks', priority: true },
      { text: 'Extra outfits & warm pajamas', qty: 3, priority: false },
      { text: 'Stroller & baby carrier', priority: true },
      { text: 'Car seat checked & installed', priority: true },
      { text: 'Favorite blanket, pacifier & small toy', priority: false }
    ]
  },
  {
    id: 'tpl-road',
    title: 'Road Trip & EV Essentials',
    icon: 'drive',
    theme: 'emerald',
    desc: 'Charging adapters, car setup & comfort snacks',
    items: [
      { text: 'EV charging adapters & charging apps ready', priority: true },
      { text: 'Phone mount & fast-charging car cables', qty: 2, priority: false },
      { text: 'Cooler with water & road snacks', priority: false },
      { text: 'Car trash bag, tissues & hand sanitizer', priority: false },
      { text: 'Compact first-aid kit & flashlight', priority: false },
      { text: 'Sunglasses & windshield sunshade', priority: false }
    ]
  },
  {
    id: 'tpl-intl',
    title: 'International Flight Kit',
    icon: 'plane',
    theme: 'sky',
    desc: 'Adapters, eSIM, carry-on comfort & customs prep',
    items: [
      { text: 'Universal travel power adapter', qty: 2, priority: true },
      { text: 'eSIM / international roaming plan activated', priority: true },
      { text: 'Printed / digital copy of passports & hotel address', priority: false },
      { text: 'Travel pillow, earplugs & sleep mask', priority: false },
      { text: 'Empty reusable water bottle for after security', priority: false },
      { text: 'Portable power bank (carry-on only)', priority: true }
    ]
  },
  {
    id: 'tpl-cold',
    title: 'Mountain & Cold Layers',
    icon: 'snowflake',
    theme: 'violet',
    desc: 'Thermal layers, jackets & cold-weather comfort',
    items: [
      { text: 'Warm insulated jackets', priority: true },
      { text: 'Thermal base layers & sweaters', qty: 2, priority: false },
      { text: 'Beanies, gloves & warm socks', priority: false },
      { text: 'Lip balm & hand lotion', priority: false },
      { text: 'Hand warmers for evening outings', priority: false }
    ]
  },
  {
    id: 'tpl-beach',
    title: 'Beach & Pool Day',
    icon: 'sun',
    theme: 'amber',
    desc: 'Swimwear, sun protection & quick-dry gear',
    items: [
      { text: 'Swimsuits & cover-ups', qty: 2, priority: false },
      { text: 'SPF 50 sunscreen & after-sun aloe', priority: true },
      { text: 'Sunglasses & sun hats', priority: false },
      { text: 'Quick-dry towels & flip-flops', priority: false },
      { text: 'Waterproof phone pouch & wet bag', priority: false }
    ]
  }
];

const dismissedSmartTrips = new Set();

function resolveGroupVisuals(grp, idx = 0) {
  const titleLow = String(grp?.title || '').toLowerCase();
  let iconKey = grp?.icon;
  let themeKey = grp?.theme;

  if (!iconKey || !ICONS[iconKey]) {
    if (grp?.id === 'bookings' || /book|reserv|ticket|flight|doc/.test(titleLow)) iconKey = 'ticket';
    else if (/baby|toddler|kid|diaper/.test(titleLow)) iconKey = 'baby';
    else if (/car|road|ev|drive/.test(titleLow)) iconKey = 'drive';
    else if (/cold|snow|mountain|winter/.test(titleLow)) iconKey = 'snowflake';
    else if (/beach|pool|sun|summer/.test(titleLow)) iconKey = 'sun';
    else if (/med|health|first aid/.test(titleLow)) iconKey = 'medkit';
    else iconKey = ICONS.suitcase ? 'suitcase' : 'checklist';
  }

  if (!themeKey || !CHECKLIST_THEMES[themeKey]) {
    if (grp?.id === 'bookings' || /book|reserv|ticket/.test(titleLow)) themeKey = 'orange';
    else if (grp?.id === 'prep' || /before|pack|leav/.test(titleLow)) themeKey = 'sky';
    else if (/baby|toddler|kid/.test(titleLow)) themeKey = 'rose';
    else if (/road|ev|drive/.test(titleLow)) themeKey = 'emerald';
    else {
      const keys = Object.keys(CHECKLIST_THEMES);
      themeKey = keys[idx % keys.length];
    }
  }

  return {
    iconKey,
    iconSvg: ICONS[iconKey] || ICONS.checklist || ICONS.star,
    themeKey,
    theme: CHECKLIST_THEMES[themeKey] || CHECKLIST_THEMES.sky
  };
}

function normalizeChecklistItem(item) {
  return {
    id: item?.id || uid('c'),
    text: String(item?.text || '').trim(),
    done: Boolean(item?.done),
    qty: Math.max(1, Math.min(99, Number(item?.qty) || 1)),
    priority: Boolean(item?.priority),
    travelerId: String(item?.travelerId || '').trim()
  };
}

/**
 * ============================================================================
 * READINESS STATS, MILESTONE STATUS & LOCAL RULE-BASED PACKING SUGGESTIONS
 * ============================================================================
 */
export function getReadinessStats() {
  const groups = Array.isArray(appStore.state?.checklists) ? appStore.state.checklists : [];
  let total = 0;
  let done = 0;
  let priorityLeft = 0;
  let completedGroups = 0;

  groups.forEach((g) => {
    const items = Array.isArray(g?.items) ? g.items : [];
    total += items.length;
    const gDone = items.filter((i) => i.done).length;
    done += gDone;
    priorityLeft += items.filter((i) => i.priority && !i.done).length;
    if (items.length > 0 && gDone === items.length) completedGroups++;
  });

  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return {
    done,
    total,
    remaining: Math.max(0, total - done),
    percent,
    priorityLeft,
    completedGroups,
    totalGroups: groups.length
  };
}

function getMilestoneInfo(percent, total) {
  if (total === 0) {
    return {
      label: 'Add First Item',
      cls: 'bg-white/8 border-white/15 text-white/65',
      dot: 'bg-white/50'
    };
  }
  if (percent === 100) {
    return {
      label: 'Ready for Takeoff!',
      cls: 'bg-emerald-500/22 border-emerald-400/50 text-emerald-100 shadow-sm shadow-emerald-500/20',
      dot: 'bg-emerald-300 animate-ping'
    };
  }
  if (percent >= 75) {
    return {
      label: 'Almost Ready',
      cls: 'bg-sky-500/20 border-sky-400/45 text-sky-100',
      dot: 'bg-sky-300'
    };
  }
  if (percent >= 26) {
    return {
      label: 'Packing in Progress',
      cls: 'bg-amber-500/18 border-amber-400/40 text-amber-100',
      dot: 'bg-amber-300'
    };
  }
  return {
    label: 'Just Getting Started',
    cls: 'bg-orange-500/18 border-orange-400/40 text-orange-100',
    dot: 'bg-orange-300'
  };
}

/**
 * Pure Local Rule-Based Packing Tips (Checks Trip Temps, Notes, Travelers & Currencies — Zero AI)
 */
function getLocalSmartSuggestions(state) {
  const tripId = state?.id || '';
  if (dismissedSmartTrips.has(tripId)) return [];

  const existingTextBlob = (state?.checklists || [])
    .flatMap((g) => (g?.items || []).map((i) => String(i.text || '').toLowerCase()))
    .join(' | ');

  const hasKeyword = (regex) => regex.test(existingTextBlob);
  const suggestions = [];

  const days = Array.isArray(state?.days) ? state.days : [];
  const temps = days
    .map((d) => {
      const m = String(d?.temp || '').match(/-?\d+/);
      return m ? Number(m[0]) : null;
    })
    .filter((n) => n !== null);
  const minTemp = temps.length ? Math.min(...temps) : null;
  const maxTemp = temps.length ? Math.max(...temps) : null;
  const tripTextBlob = days.map((d) => `${d?.subtitle || ''} ${d?.noteBody || ''} ${d?.scene || ''}`).join(' ').toLowerCase();

  const isColdTrip = (minTemp !== null && minTemp <= 58) || /snow|colder|mountain|tram|winter|chilly/.test(tripTextBlob);
  const isWarmTrip = (maxTemp !== null && maxTemp >= 78) || /beach|desert|pool|sunny/.test(tripTextBlob);
  const isRainyTrip = /rain|shower|storm|umbrella/.test(tripTextBlob);
  const hasIntlCur = Array.isArray(state?.budget?.tripCurrencies)
    ? state.budget.tripCurrencies.length > 0
    : Boolean(state?.budget?.tripCurrency);
  const travelers = Array.isArray(state?.budget?.travelers) ? state.budget.travelers : [];
  const infantOrKid = travelers.find((t) => t.group === 'infant' || t.group === 'kid');

  if (isColdTrip && !hasKeyword(/jacket|coat|beanie|warm layer|glove/)) {
    suggestions.push({
      id: 'sug-warm',
      reason: minTemp !== null && minTemp <= 58 ? `${minTemp}°F forecast` : 'Cool mountain air',
      label: 'Warm jackets & layers',
      priority: true,
      travelerId: ''
    });
  }

  if (isWarmTrip && !hasKeyword(/sunscreen|spf|sunglass/)) {
    suggestions.push({
      id: 'sug-sun',
      reason: maxTemp !== null && maxTemp >= 78 ? `${maxTemp}°F sunny` : 'Sunny outdoor day',
      label: 'SPF 50 sunscreen & sunglasses',
      priority: false,
      travelerId: ''
    });
  }

  if (isRainyTrip && !hasKeyword(/umbrella|rain/)) {
    suggestions.push({
      id: 'sug-rain',
      reason: 'Rain possible',
      label: 'Compact umbrella & rain jacket',
      priority: true,
      travelerId: ''
    });
  }

  if (hasIntlCur && !hasKeyword(/adapter|passport|esim|roaming/)) {
    suggestions.push({
      id: 'sug-intl',
      reason: 'International FX active',
      label: 'Passports & universal travel adapter',
      priority: true,
      travelerId: ''
    });
  }

  if (infantOrKid && !hasKeyword(/diaper|wipes|stroller|car seat|formula/)) {
    suggestions.push({
      id: 'sug-kid',
      reason: `For ${infantOrKid.name}`,
      label: `Essentials & snacks for ${infantOrKid.name}`,
      priority: true,
      travelerId: infantOrKid.id
    });
  }

  return suggestions.slice(0, 4);
}

/**
 * ============================================================================
 * COLLAPSIBLE PANEL TOGGLE (MATCHING BOOKI & NOTES)
 * ============================================================================
 */
export function setChecklistPanelExpanded(expanded) {
  appStore.checklistPanelExpanded = Boolean(expanded);
  const wrap = document.getElementById('checklistBodyWrap');
  const iconEl = document.getElementById('toggleChecklistIcon');
  const btn = document.getElementById('toggleChecklistBtn');
  if (!wrap) return;

  wrap.classList.toggle('hidden', !appStore.checklistPanelExpanded);
  if (iconEl) iconEl.innerHTML = appStore.checklistPanelExpanded ? ICONS.eyeOff : ICONS.eye;
  if (btn) {
    const labelText = appStore.checklistPanelExpanded ? 'Hide Trip Checklist' : 'Show Trip Checklist';
    btn.setAttribute('aria-expanded', String(appStore.checklistPanelExpanded));
    btn.setAttribute('aria-label', labelText);
    btn.title = labelText;
    btn.className = appStore.checklistPanelExpanded
      ? 'w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 hover:text-white flex items-center justify-center transition-all hover:scale-[1.03] active:scale-95 cursor-pointer shrink-0'
      : 'w-9 h-9 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 hover:text-white flex items-center justify-center transition-all hover:scale-[1.03] active:scale-95 cursor-pointer shrink-0';
  }
}

/**
 * ============================================================================
 * DRAG & DROP STATE (REORDER WITHIN A GROUP OR MOVE ACROSS GROUPS)
 * ============================================================================
 */
let activeChecklistDrag = null;

function clearChecklistDragVisuals() {
  document.querySelectorAll('[data-chk-row], [data-chk-group-card]').forEach((el) => {
    el.classList.remove('is-dragging', 'is-drop-before', 'is-drop-after', 'is-drag-over');
  });
}

function moveChecklistItemByDrag(sourceGroupId, itemId, targetGroupId, targetItemId = null, dropAfter = false) {
  const groups = appStore.state.checklists || [];
  const srcGrp = groups.find((g) => g.id === sourceGroupId);
  const tgtGrp = groups.find((g) => g.id === targetGroupId);
  if (!srcGrp || !tgtGrp) return;

  const fromIdx = (srcGrp.items || []).findIndex((i) => i.id === itemId);
  if (fromIdx < 0) return;

  const [moved] = srcGrp.items.splice(fromIdx, 1);

  if (targetItemId) {
    const tgtIdx = (tgtGrp.items || []).findIndex((i) => i.id === targetItemId);
    if (tgtIdx >= 0) {
      const insertIdx = dropAfter ? tgtIdx + 1 : tgtIdx;
      tgtGrp.items.splice(insertIdx, 0, moved);
    } else {
      tgtGrp.items.push(moved);
    }
  } else {
    tgtGrp.items.push(moved);
  }

  renderChecklist();
  scheduleCloudSave();
  showToast(sourceGroupId === targetGroupId ? 'Item order updated' : `Moved to "${tgtGrp.title}"`);
}

/**
 * ============================================================================
 * MASTER TRIP CHECKLIST RENDERER
 * ============================================================================
 */
let checkedAnimTimer = null;
let groupDoneAnimTimer = null;

export function renderChecklist() {
  const state = appStore.state;
  if (!state) return;
  if (!Array.isArray(state.checklists)) state.checklists = [];

  const travelers = Array.isArray(state.budget?.travelers) ? state.budget.travelers : [];
  const travelerById = new Map(travelers.map((t) => [t.id, t]));

  const stats = getReadinessStats();
  const milestone = getMilestoneInfo(stats.percent, stats.total);

  // 1. Update Header Telemetry, Progress Bar & Milestone Pill
  const countEl = document.getElementById('checkCount');
  const badgeEl = document.getElementById('progressBadge');
  const barEl = document.getElementById('progressBar');
  const milestoneEl = document.getElementById('checklistMilestoneBadge');

  if (countEl) {
    const extra = stats.priorityLeft > 0 ? ` · ${stats.priorityLeft} must-have left` : '';
    countEl.textContent = `${stats.done} of ${stats.total} complete${extra}`;
  }
  if (badgeEl) {
    badgeEl.textContent = `${stats.percent}%`;
    badgeEl.className = stats.percent === 100 && stats.total > 0
      ? 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/22 border border-emerald-400/50 text-emerald-200 tabular-nums shadow-sm'
      : 'px-3 py-1 rounded-full text-xs font-bold bg-sky-400/15 border border-sky-400/30 text-sky-300 tabular-nums';
  }
  if (barEl) {
    barEl.style.width = `${stats.percent}%`;
    barEl.className = stats.percent === 100 && stats.total > 0
      ? 'relative h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 transition-all duration-500 ease-out'
      : 'relative h-full rounded-full bg-gradient-to-r from-orange-400 via-amber-300 to-sky-400 transition-all duration-500 ease-out';
  }
  if (milestoneEl) {
    milestoneEl.className = `inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold transition-all ${milestone.cls}`;
    milestoneEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${milestone.dot}"></span><span>${esc(milestone.label)}</span>`;
  }

  renderHero();

  // 2. Render Local Rule-Based Smart Packing Suggestions Bar
  const smartBar = document.getElementById('checklistSmartBar');
  if (smartBar) {
    const suggestions = getLocalSmartSuggestions(state);
    if (suggestions.length === 0) {
      smartBar.classList.add('hidden');
      smartBar.innerHTML = '';
    } else {
      smartBar.classList.remove('hidden');
      smartBar.innerHTML = `
        <div class="rounded-2xl bg-gradient-to-r from-sky-500/12 via-indigo-500/10 to-orange-500/12 border border-sky-400/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 animate-slideDown">
          <div class="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-200 shrink-0">
              <span class="text-amber-300">${ICONS.sparkles || ICONS.highlight}</span>
              <span>Trip Tips:</span>
            </span>
            <div class="flex flex-wrap items-center gap-1.5">
              ${suggestions.map((s) => {
                const sugTrv = s.travelerId ? travelerById.get(s.travelerId) : null;
                return `
                  <button
                    type="button"
                    data-add-smart-tip="${esc(s.id)}"
                    title="${esc(s.reason)} — Click to add to checklist"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 hover:bg-sky-500/25 border border-white/15 hover:border-sky-300/50 text-[11px] font-medium text-white/90 transition-all cursor-pointer active:scale-95"
                  >
                    <span class="text-sky-300 font-bold">+</span>
                    ${sugTrv ? renderTravelerAvatarHtml(sugTrv, { size: 'xs' }) : ''}
                    <span>${esc(s.label)}</span>
                    <span class="text-[9px] font-semibold text-white/45 hidden sm:inline">(${esc(s.reason)})</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
          <button type="button" id="dismissSmartChecklistTips" title="Dismiss tips for this trip" class="p-1 rounded-lg text-white/45 hover:text-white cursor-pointer shrink-0">
            ${ICONS.close}
          </button>
        </div>
      `;

      smartBar.querySelectorAll('[data-add-smart-tip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = suggestions.find((s) => s.id === btn.dataset.addSmartTip);
          if (!picked) return;
          let targetGrp = state.checklists.find((g) => g.id === 'prep') || state.checklists[state.checklists.length - 1];
          if (!targetGrp) {
            targetGrp = { id: uid('chkgrp'), title: 'Before leaving', icon: 'suitcase', theme: 'sky', items: [] };
            state.checklists.push(targetGrp);
          }
          targetGrp.items.push({
            id: uid('c'),
            text: picked.label,
            done: false,
            qty: 1,
            priority: Boolean(picked.priority),
            travelerId: picked.travelerId || ''
          });
          renderChecklist();
          scheduleCloudSave();
          showToast(`Added "${picked.label}" to ${targetGrp.title}`);
        });
      });

      document.getElementById('dismissSmartChecklistTips')?.addEventListener('click', () => {
        dismissedSmartTrips.add(state.id || '');
        smartBar.classList.add('hidden');
      });
    }
  }

  // 3. Render Status & Traveler Filter Bar (Cute Framed Avatars)
  const filterBar = document.getElementById('checklistFilterBar');
  const activeStatus = appStore.checklistStatusFilter || 'all';
  const activeTraveler = appStore.checklistTravelerFilter || 'all';

  if (filterBar) {
    const statusPills = [
      { key: 'all', label: 'All', count: stats.total },
      { key: 'todo', label: 'To Pack', count: stats.remaining },
      { key: 'done', label: 'Done', count: stats.done }
    ];
    if (stats.priorityLeft > 0 || activeStatus === 'priority') {
      statusPills.push({ key: 'priority', label: '★ Must-Have', count: stats.priorityLeft });
    }

    const statusHtml = statusPills.map((p) => {
      const isAct = activeStatus === p.key;
      return `
        <button
          type="button"
          data-chk-status-filter="${p.key}"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
            isAct
              ? 'bg-white/20 border-white/40 text-white shadow-sm'
              : 'bg-black/30 border-white/10 text-white/60 hover:bg-white/10 hover:text-white'
          }"
        >
          <span>${esc(p.label)}</span>
          <span class="text-[10px] opacity-80 tabular-nums">${p.count}</span>
        </button>
      `;
    }).join('');

    const travelerHtml = travelers.length > 0 ? `
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-chk-trv-filter="all"
          class="px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
            activeTraveler === 'all'
              ? 'bg-sky-500/22 border-sky-400/45 text-sky-100'
              : 'bg-black/30 border-white/10 text-white/55 hover:bg-white/10 hover:text-white'
          }"
        >Everyone</button>
        <button
          type="button"
          data-chk-trv-filter="shared"
          class="px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
            activeTraveler === 'shared'
              ? 'bg-white/20 border-white/40 text-white'
              : 'bg-black/30 border-white/10 text-white/55 hover:bg-white/10 hover:text-white'
          }"
        >Shared</button>
        ${travelers.map((t) => {
          const tc = TRAVELER_COLORS[t.color] || TRAVELER_COLORS.sky;
          const isAct = activeTraveler === t.id;
          return `
            <button
              type="button"
              data-chk-trv-filter="${esc(t.id)}"
              class="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                isAct
                  ? `${tc.chip} ring-1 ring-white/40`
                  : 'bg-black/30 border-white/10 text-white/60 hover:bg-white/10 hover:text-white'
              }"
            >
              ${renderTravelerAvatarHtml(t, { size: 'xs' })}
              <span>${esc(t.name)}</span>
            </button>
          `;
        }).join('')}
      </div>
    ` : '';

    filterBar.innerHTML = `
      <div class="flex flex-wrap items-center gap-1.5">${statusHtml}</div>
      ${travelerHtml}
    `;

    filterBar.querySelectorAll('[data-chk-status-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appStore.checklistStatusFilter = btn.dataset.chkStatusFilter;
        renderChecklist();
      });
    });

    filterBar.querySelectorAll('[data-chk-trv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appStore.checklistTravelerFilter = btn.dataset.chkTrvFilter;
        renderChecklist();
      });
    });
  }

  // 4. Render 2-Column Checklist Group Cards
  const container = document.getElementById('checklistContainer');
  if (!container) return;

  if (state.checklists.length === 0) {
    container.innerHTML = `
      <div class="col-span-full rounded-2xl border border-dashed border-white/15 bg-black/25 p-7 text-center space-y-3">
        <div class="mx-auto w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-500/20 to-emerald-500/20 border border-white/15 flex items-center justify-center">
          ${ICONS.checklistMascot || ICONS.checklist}
        </div>
        <div class="space-y-1">
          <div class="text-sm font-semibold text-white">No Checklists Yet</div>
          <p class="text-xs text-white/55 max-w-md mx-auto">Start from a 1-click packing template or build your own custom checklist.</p>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <button type="button" id="emptyOpenTemplatesBtn" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/20 border border-white/15 text-white cursor-pointer">
            Browse Templates
          </button>
          <button type="button" id="emptyAddGroupBtn" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-orange-500 to-sky-500 text-white cursor-pointer">
            + New Checklist
          </button>
        </div>
      </div>
    `;
    document.getElementById('emptyOpenTemplatesBtn')?.addEventListener('click', openChecklistTemplatesModal);
    document.getElementById('emptyAddGroupBtn')?.addEventListener('click', () => openChecklistCategoryModal(null));
    return;
  }

  const hasActiveFilter = activeStatus !== 'all' || activeTraveler !== 'all';

  container.innerHTML = state.checklists.map((grp, gIdx) => {
    const visuals = resolveGroupVisuals(grp, gIdx);
    const rawItems = Array.isArray(grp.items) ? grp.items : [];
    const totalGrp = rawItems.length;
    const doneGrp = rawItems.filter((i) => i.done).length;
    const grpPct = totalGrp === 0 ? 0 : Math.round((doneGrp / totalGrp) * 100);
    const isGroupComplete = totalGrp > 0 && doneGrp === totalGrp;
    const isJustCompletedGrp = appStore.justCompletedGroupId === grp.id;

    const visibleItems = rawItems.filter((item) => {
      if (activeStatus === 'todo' && item.done) return false;
      if (activeStatus === 'done' && !item.done) return false;
      if (activeStatus === 'priority' && (!item.priority || item.done)) return false;

      if (activeTraveler === 'shared' && item.travelerId) return false;
      if (activeTraveler !== 'all' && activeTraveler !== 'shared' && item.travelerId !== activeTraveler) return false;
      return true;
    });

    return `
      <div
        data-chk-group-card="${esc(grp.id)}"
        class="checklist-group-card group/cat relative rounded-2xl border p-3.5 sm:p-4 space-y-3 overflow-hidden transition-all duration-300 ${
          isGroupComplete
            ? 'is-all-done border-emerald-400/35 bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.03] to-black/30'
            : 'border-white/12 bg-white/[0.03] hover:border-white/20'
        } ${isJustCompletedGrp ? 'just-completed-group' : ''}"
      >
        <!-- Top Theme Accent Beam -->
        <div class="pointer-events-none absolute top-0 left-5 right-5 h-[2px] rounded-full opacity-75 ${isGroupComplete ? 'bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400' : visuals.theme.accent}"></div>

        <!-- Card Header -->
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0 flex-1">
              <span class="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 shadow-md ${
                isGroupComplete
                  ? 'bg-emerald-500/22 border-emerald-400/45 text-emerald-200'
                  : visuals.theme.badge
              }">
                ${isGroupComplete ? ICONS.check : visuals.iconSvg}
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h4 class="text-xs sm:text-sm font-bold text-white tracking-tight truncate">${esc(grp.title)}</h4>
                  ${isGroupComplete ? `
                    <span class="px-2 py-0.2 rounded-full bg-emerald-500/22 border border-emerald-400/45 text-[9px] font-bold uppercase tracking-wider text-emerald-200">
                      All Done
                    </span>
                  ` : ''}
                </div>
                <div class="text-[10px] text-white/50 tabular-nums mt-0.5">
                  ${doneGrp}/${totalGrp} packed${totalGrp > 0 ? ` · ${grpPct}%` : ''}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-0.5 shrink-0 opacity-100 sm:opacity-0 sm:group-hover/cat:opacity-100 transition-opacity duration-200">
              <button type="button" data-edit-chk-grp="${esc(grp.id)}" title="Edit Checklist Title & Theme" class="p-1.5 rounded-lg text-white/55 hover:text-sky-300 hover:bg-sky-400/15 cursor-pointer">${ICONS.edit}</button>
              <button type="button" data-del-chk-grp="${esc(grp.id)}" title="Delete Checklist" class="p-1.5 rounded-lg text-white/45 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer">${ICONS.trash}</button>
            </div>
          </div>

          <!-- Slim Per-Group Progress Bar -->
          <div class="h-1.5 w-full rounded-full bg-black/45 overflow-hidden">
            <div
              class="h-full rounded-full bg-gradient-to-r ${isGroupComplete ? 'from-emerald-400 to-sky-400' : visuals.theme.bar} transition-all duration-500 ease-out"
              style="width: ${grpPct}%;"
            ></div>
          </div>
        </div>

        <!-- Checklist Items -->
        <div class="space-y-1.5">
          ${visibleItems.length === 0 ? `
            <div class="rounded-xl border border-dashed border-white/10 bg-black/20 px-3 py-3 text-center text-[11px] text-white/45">
              ${totalGrp === 0
                ? 'Empty list — type below to add your first item.'
                : hasActiveFilter
                  ? 'No items in this list match the active filter.'
                  : 'All clear!'}
            </div>
          ` : visibleItems.map((rawIt) => {
              const it = normalizeChecklistItem(rawIt);
              const trv = it.travelerId ? travelerById.get(it.travelerId) : null;
              const trvColor = trv ? (TRAVELER_COLORS[trv.color] || TRAVELER_COLORS.sky) : null;
              const isJustChecked = appStore.justCheckedItemId === it.id;

              return `
                <div
                  draggable="true"
                  data-chk-row="1"
                  data-grp="${esc(grp.id)}"
                  data-item="${esc(it.id)}"
                  class="checklist-row group/item flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-all duration-200 ${
                    it.done
                      ? 'bg-emerald-500/[0.06] border-emerald-400/20'
                      : it.priority
                        ? 'bg-amber-500/[0.08] hover:bg-amber-500/[0.13] border-amber-400/30'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/8 hover:border-white/18'
                  } ${isJustChecked ? 'just-checked' : ''}"
                >
                  <div class="flex items-center gap-2 min-w-0 flex-1">
                    <span title="Drag to reorder or move to another checklist" class="drag-handle p-0.5 text-white/25 hover:text-sky-300 transition-colors shrink-0">
                      ${ICONS.grip}
                    </span>

                    <button
                      type="button"
                      data-toggle-chk="${esc(it.id)}"
                      data-grp="${esc(grp.id)}"
                      aria-label="Toggle ${esc(it.text)}"
                      class="checklist-checkbox w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                        it.done
                          ? 'is-checked bg-gradient-to-br from-emerald-400 to-sky-400 border-transparent text-slate-950 shadow-sm shadow-emerald-500/30'
                          : 'border-white/30 bg-black/35 hover:border-sky-300 text-transparent'
                      }"
                    >${it.done ? ICONS.check : ''}</button>

                    <button
                      type="button"
                      data-toggle-chk="${esc(it.id)}"
                      data-grp="${esc(grp.id)}"
                      class="text-left min-w-0 flex-1 flex flex-wrap items-center gap-1.5 cursor-pointer"
                    >
                      <span class="text-xs sm:text-[13px] leading-snug break-words transition-all ${it.done ? 'line-through text-white/40' : 'text-white/92'}">
                        ${esc(it.text)}
                      </span>
                      ${it.qty > 1 ? `
                        <span class="px-1.5 py-0.2 rounded-md bg-white/12 border border-white/15 text-[10px] font-bold text-sky-200 tabular-nums shrink-0">×${it.qty}</span>
                      ` : ''}
                      ${trv ? `
                        <span class="inline-flex items-center gap-1 pl-0.5 pr-1.5 py-0.2 rounded-full border text-[9px] font-bold shrink-0 ${trvColor.chip}">
                          ${renderTravelerAvatarHtml(trv, { size: 'xs' })}
                          <span>${esc(trv.name)}</span>
                        </span>
                      ` : ''}
                    </button>
                  </div>

                  <div class="flex items-center gap-0.5 shrink-0 transition-opacity duration-150 ${it.priority ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover/item:opacity-100'}">
                    <button
                      type="button"
                      data-star-chk-grp="${esc(grp.id)}"
                      data-star-chk-item="${esc(it.id)}"
                      title="${it.priority ? 'Remove Must-Have star' : 'Mark as Must-Have'}"
                      class="p-1 rounded-lg transition-colors cursor-pointer ${it.priority ? 'text-amber-300 hover:bg-amber-400/15' : 'text-white/35 hover:text-amber-300 hover:bg-white/10'}"
                    >${ICONS.star}</button>
                    <button
                      type="button"
                      data-edit-chk-grp="${esc(grp.id)}"
                      data-edit-chk-item="${esc(it.id)}"
                      title="Edit item, quantity & traveler"
                      class="p-1 rounded-lg text-white/45 hover:text-sky-300 hover:bg-sky-400/15 cursor-pointer"
                    >${ICONS.edit}</button>
                    <button
                      type="button"
                      data-del-chk-grp="${esc(grp.id)}"
                      data-del-chk-item="${esc(it.id)}"
                      title="Remove item"
                      class="p-1 rounded-lg text-white/40 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                    >${ICONS.trash}</button>
                  </div>
                </div>
              `;
            }).join('')}
        </div>

        <!-- Inline Quick-Add Input Bar -->
        <form data-quick-add-form="${esc(grp.id)}" class="flex items-center gap-1.5 pt-2 border-t border-white/8">
          <input
            type="text"
            name="quickText"
            placeholder="+ Quick add item…"
            class="flex-1 min-w-0 rounded-xl border border-white/12 bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          />
          <button
            type="button"
            data-open-item-modal="${esc(grp.id)}"
            title="Add with quantity, Must-Have star & traveler tag"
            class="px-2 py-1.5 rounded-xl bg-white/8 hover:bg-white/16 border border-white/12 text-[11px] font-semibold text-white/70 hover:text-white cursor-pointer shrink-0"
          >Details</button>
          <button
            type="submit"
            title="Add item"
            class="w-8 h-8 rounded-xl bg-gradient-to-r from-orange-500/85 to-sky-500/85 hover:from-orange-400 hover:to-sky-400 text-white flex items-center justify-center shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
          >${ICONS.plus}</button>
        </form>
      </div>
    `;
  }).join('');

  // 5. Bind Group & Row Actions
  container.querySelectorAll('[data-toggle-chk]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const grp = state.checklists.find((g) => g.id === btn.dataset.grp);
      const item = grp?.items.find((i) => i.id === btn.dataset.toggleChk);
      if (!grp || !item) return;

      const wasAllDone = grp.items.length > 0 && grp.items.every((i) => i.done);
      item.done = !item.done;

      if (item.done) {
        appStore.justCheckedItemId = item.id;
        clearTimeout(checkedAnimTimer);
        checkedAnimTimer = setTimeout(() => {
          if (appStore.justCheckedItemId === item.id) appStore.justCheckedItemId = null;
        }, 650);
      }

      const isNowAllDone = grp.items.length > 0 && grp.items.every((i) => i.done);
      if (!wasAllDone && isNowAllDone) {
        appStore.justCompletedGroupId = grp.id;
        clearTimeout(groupDoneAnimTimer);
        groupDoneAnimTimer = setTimeout(() => {
          if (appStore.justCompletedGroupId === grp.id) appStore.justCompletedGroupId = null;
        }, 1200);
        showToast(`"${grp.title}" is 100% complete!`);
      }

      renderChecklist();
      scheduleCloudSave();
    });
  });

  container.querySelectorAll('[data-star-chk-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const grp = state.checklists.find((g) => g.id === btn.dataset.starChkGrp);
      const item = grp?.items.find((i) => i.id === btn.dataset.starChkItem);
      if (!item) return;
      item.priority = !item.priority;
      renderChecklist();
      scheduleCloudSave();
    });
  });

  container.querySelectorAll('[data-quick-add-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const grp = state.checklists.find((g) => g.id === form.dataset.quickAddForm);
      if (!grp) return;
      const inp = form.querySelector('input[name="quickText"]');
      const text = inp?.value.trim() || '';
      if (!text) return;

      const autoTrvId = (activeTraveler && activeTraveler !== 'all' && activeTraveler !== 'shared')
        ? activeTraveler
        : '';

      grp.items.push({
        id: uid('c'),
        text,
        done: false,
        qty: 1,
        priority: activeStatus === 'priority',
        travelerId: autoTrvId
      });
      renderChecklist();
      scheduleCloudSave();
      showToast(`Added "${text}"`);
    });
  });

  container.querySelectorAll('[data-open-item-modal]').forEach((btn) => {
    btn.addEventListener('click', () => openChecklistItemModal(btn.dataset.openItemModal, null));
  });

  container.querySelectorAll('[data-edit-chk-grp]').forEach((btn) => {
    btn.addEventListener('click', () => openChecklistCategoryModal(btn.dataset.editChkGrp));
  });

  container.querySelectorAll('[data-del-chk-grp]').forEach((btn) => {
    if (btn.hasAttribute('data-del-chk-item')) return;
    btn.addEventListener('click', () => {
      const grp = state.checklists.find((g) => g.id === btn.dataset.delChkGrp);
      if (!grp) return;
      openConfirmDeleteModal({
        title: 'Delete Checklist',
        itemName: grp.title,
        detail: `This will remove "${grp.title}" and all ${grp.items.length} item(s) inside it.`,
        onConfirm: () => {
          state.checklists = state.checklists.filter((g) => g.id !== grp.id);
          renderChecklist();
          scheduleCloudSave();
          showToast(`Deleted "${grp.title}"`);
        }
      });
    });
  });

  container.querySelectorAll('[data-edit-chk-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openChecklistItemModal(btn.dataset.editChkGrp, btn.dataset.editChkItem);
    });
  });

  container.querySelectorAll('[data-del-chk-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const grp = state.checklists.find((g) => g.id === btn.dataset.delChkGrp);
      const item = grp?.items.find((i) => i.id === btn.dataset.delChkItem);
      if (!grp || !item) return;
      openConfirmDeleteModal({
        title: 'Delete Checklist Item',
        itemName: item.text,
        detail: `Do you want to remove this item from "${grp.title}"?`,
        onConfirm: () => {
          grp.items = grp.items.filter((i) => i.id !== item.id);
          renderChecklist();
          scheduleCloudSave();
          showToast('Checklist item removed');
        }
      });
    });
  });

  // 6. Bind Drag & Drop (Within Group + Across Groups)
  container.querySelectorAll('[data-chk-row]').forEach((row) => {
    row.addEventListener('dragstart', (e) => {
      if (e.target.closest('button, input, select')) {
        e.preventDefault();
        return;
      }
      activeChecklistDrag = {
        sourceGroupId: row.dataset.grp,
        itemId: row.dataset.item
      };
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', JSON.stringify(activeChecklistDrag));
      } catch (err) {
        // Ignore dataTransfer restrictions
      }
      row.classList.add('is-dragging');
    });

    row.addEventListener('dragend', () => {
      activeChecklistDrag = null;
      clearChecklistDragVisuals();
    });

    row.addEventListener('dragover', (e) => {
      if (!activeChecklistDrag || activeChecklistDrag.itemId === row.dataset.item) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const rect = row.getBoundingClientRect();
      const dropAfter = e.clientY > rect.top + rect.height / 2;
      row.classList.toggle('is-drop-after', dropAfter);
      row.classList.toggle('is-drop-before', !dropAfter);
    });

    row.addEventListener('dragleave', () => {
      row.classList.remove('is-drop-before', 'is-drop-after');
    });

    row.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!activeChecklistDrag) return;
      const { sourceGroupId, itemId } = activeChecklistDrag;
      const targetGroupId = row.dataset.grp;
      const targetItemId = row.dataset.item;
      const rect = row.getBoundingClientRect();
      const dropAfter = e.clientY > rect.top + rect.height / 2;

      activeChecklistDrag = null;
      clearChecklistDragVisuals();
      if (itemId === targetItemId) return;
      moveChecklistItemByDrag(sourceGroupId, itemId, targetGroupId, targetItemId, dropAfter);
    });
  });

  container.querySelectorAll('[data-chk-group-card]').forEach((card) => {
    const targetGroupId = card.dataset.chkGroupCard;

    card.addEventListener('dragover', (e) => {
      if (!activeChecklistDrag) return;
      if (e.target.closest('[data-chk-row]')) {
        card.classList.remove('is-drag-over');
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      card.classList.add('is-drag-over');
    });

    card.addEventListener('dragleave', (e) => {
      if (!card.contains(e.relatedTarget)) {
        card.classList.remove('is-drag-over');
      }
    });

    card.addEventListener('drop', (e) => {
      if (!activeChecklistDrag || e.target.closest('[data-chk-row]')) return;
      e.preventDefault();
      const { sourceGroupId, itemId } = activeChecklistDrag;
      activeChecklistDrag = null;
      clearChecklistDragVisuals();
      moveChecklistItemByDrag(sourceGroupId, itemId, targetGroupId, null, true);
    });
  });
}

/**
 * ============================================================================
 * MODAL 1: ADD / EDIT CHECKLIST GROUP (With Cute Icon & Theme Color Picker)
 * ============================================================================
 */
export function openChecklistCategoryModal(groupId = null) {
  const state = appStore.state;
  const existing = groupId ? state.checklists.find((g) => g.id === groupId) : null;
  const initVisuals = existing ? resolveGroupVisuals(existing, 0) : { iconKey: 'suitcase', themeKey: 'sky' };
  let selectedIcon = initVisuals.iconKey;
  let selectedTheme = initVisuals.themeKey;
  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40';

  openModal({
    title: existing ? 'Edit Checklist Group' : 'Create New Checklist',
    bodyHtml: `
      <div class="space-y-4">
        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1">Checklist Title</label>
          <input id="chkCatTitle" placeholder="e.g. Baby Gear, Documents, Tech & Chargers" class="${inp}" value="${esc(existing ? existing.title : '')}" />
        </div>

        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1.5">Card Theme Color</label>
          <div class="flex flex-wrap gap-2">
            ${Object.entries(CHECKLIST_THEMES).map(([k, t]) => `
              <button type="button" data-chk-theme="${k}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-all ${t.badge} ${
                selectedTheme === k ? 'ring-2 ring-white scale-105' : 'opacity-65 hover:opacity-100'
              }">
                <span class="w-2 h-2 rounded-full ${t.dot}"></span>
                <span>${esc(t.label)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1.5">Checklist Icon</label>
          <div class="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
            ${CHECKLIST_ICON_OPTIONS.map((opt) => `
              <button type="button" data-chk-icon="${opt.key}" class="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-semibold cursor-pointer transition-all ${
                selectedIcon === opt.key
                  ? 'bg-sky-500/22 border-sky-400/55 text-white ring-1 ring-white/40'
                  : 'bg-black/35 border-white/10 text-white/65 hover:bg-white/10 hover:text-white'
              }">
                <span class="shrink-0">${ICONS[opt.key] || ICONS.checklist}</span>
                <span class="truncate">${esc(opt.label)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: existing ? 'Save Changes' : 'Create Checklist',
        variant: 'primary',
        onClick: () => {
          const title = document.getElementById('chkCatTitle').value.trim();
          if (!title) return showToast('Please enter a checklist title', 'error');
          if (existing) {
            existing.title = title;
            existing.icon = selectedIcon;
            existing.theme = selectedTheme;
            showToast('Checklist updated');
          } else {
            state.checklists.push({
              id: uid('chkgrp'),
              title,
              icon: selectedIcon,
              theme: selectedTheme,
              items: []
            });
            showToast(`Created "${title}"`);
          }
          closeModal();
          renderChecklist();
          scheduleCloudSave();
        }
      }
    ]
  });

  document.querySelectorAll('[data-chk-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedTheme = btn.dataset.chkTheme;
      document.querySelectorAll('[data-chk-theme]').forEach((b) => {
        const k = b.dataset.chkTheme;
        const active = k === selectedTheme;
        b.className = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-all ${CHECKLIST_THEMES[k].badge} ${
          active ? 'ring-2 ring-white scale-105' : 'opacity-65 hover:opacity-100'
        }`;
      });
    });
  });

  document.querySelectorAll('[data-chk-icon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedIcon = btn.dataset.chkIcon;
      document.querySelectorAll('[data-chk-icon]').forEach((b) => {
        const active = b.dataset.chkIcon === selectedIcon;
        b.className = `flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-semibold cursor-pointer transition-all ${
          active
            ? 'bg-sky-500/22 border-sky-400/55 text-white ring-1 ring-white/40'
            : 'bg-black/35 border-white/10 text-white/65 hover:bg-white/10 hover:text-white'
        }`;
      });
    });
  });

  setTimeout(() => document.getElementById('chkCatTitle')?.focus(), 100);
}

/**
 * ============================================================================
 * MODAL 2: ADD / EDIT CHECKLIST ITEM (Quantity, Must-Have Star & Traveler Tag)
 * ============================================================================
 */
export function openChecklistItemModal(groupId, itemId = null) {
  const grp = appStore.state.checklists.find((g) => g.id === groupId);
  if (!grp) return;
  const existingRaw = itemId ? grp.items.find((i) => i.id === itemId) : null;
  const existing = existingRaw ? normalizeChecklistItem(existingRaw) : null;
  const travelers = Array.isArray(appStore.state.budget?.travelers) ? appStore.state.budget.travelers : [];
  let qtyVal = existing ? existing.qty : 1;
  const inp = 'w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40';

  const travelerOptsHtml = `<option value="" class="bg-slate-900">Shared (Everyone)</option>` +
    travelers.map((t) => `<option value="${esc(t.id)}" class="bg-slate-900" ${existing?.travelerId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');

  openModal({
    title: existing ? `Edit Item · ${grp.title}` : `Add Item · ${grp.title}`,
    bodyHtml: `
      <div class="space-y-4">
        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1">Checklist Item</label>
          <input id="chkText" placeholder="e.g. Pack extra blankets, Download tickets" class="${inp}" value="${esc(existing ? existing.text : '')}" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Quantity</label>
            <div class="flex items-center gap-2">
              <button type="button" id="chkQtyMinus" class="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-base font-bold text-white cursor-pointer">−</button>
              <input id="chkQtyInput" type="number" min="1" max="99" value="${qtyVal}" class="${inp} text-center font-bold tabular-nums" />
              <button type="button" id="chkQtyPlus" class="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-base font-bold text-white cursor-pointer">+</button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Assigned Traveler</label>
            <select id="chkTraveler" class="${inp} text-xs cursor-pointer">${travelerOptsHtml}</select>
          </div>
        </div>

        <label class="flex items-center gap-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-2.5 cursor-pointer select-none">
          <input id="chkPriority" type="checkbox" ${existing?.priority ? 'checked' : ''} class="w-4 h-4 rounded accent-amber-400 cursor-pointer" />
          <span class="text-xs font-semibold text-amber-100">Mark as Must-Have (★ Highlighted critical item)</span>
        </label>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: existing ? 'Save Item' : 'Add Item',
        variant: 'primary',
        onClick: () => {
          const text = document.getElementById('chkText').value.trim();
          if (!text) return showToast('Please enter an item description', 'error');
          const qty = Math.max(1, Math.min(99, Number(document.getElementById('chkQtyInput').value) || 1));
          const priority = Boolean(document.getElementById('chkPriority').checked);
          const travelerId = document.getElementById('chkTraveler')?.value || '';

          if (existingRaw) {
            existingRaw.text = text;
            existingRaw.qty = qty;
            existingRaw.priority = priority;
            existingRaw.travelerId = travelerId;
            showToast('Checklist item updated');
          } else {
            grp.items.push({ id: uid('c'), text, done: false, qty, priority, travelerId });
            showToast('Checklist item added');
          }
          closeModal();
          renderChecklist();
          scheduleCloudSave();
        }
      }
    ]
  });

  const qtyInp = document.getElementById('chkQtyInput');
  document.getElementById('chkQtyMinus')?.addEventListener('click', () => {
    const next = Math.max(1, (Number(qtyInp.value) || 1) - 1);
    qtyInp.value = String(next);
  });
  document.getElementById('chkQtyPlus')?.addEventListener('click', () => {
    const next = Math.min(99, (Number(qtyInp.value) || 1) + 1);
    qtyInp.value = String(next);
  });

  setTimeout(() => document.getElementById('chkText')?.focus(), 100);
}

/**
 * ============================================================================
 * MODAL 3: 1-CLICK PACKING TEMPLATES (PURE LOCAL TEMPLATES — ZERO AI)
 * ============================================================================
 */
export function openChecklistTemplatesModal() {
  const state = appStore.state;
  const existingTitles = new Set((state.checklists || []).map((g) => String(g.title || '').toLowerCase().trim()));

  openModal({
    title: 'Packing Templates · 1-Click Add',
    bodyHtml: `
      <div class="space-y-3">
        <p class="text-xs text-white/60 leading-relaxed">
          Drop ready-made checklists straight into your trip. You can edit, check off, or drag items freely afterward.
        </p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${CHECKLIST_TEMPLATES.map((tpl) => {
            const theme = CHECKLIST_THEMES[tpl.theme] || CHECKLIST_THEMES.sky;
            const alreadyAdded = existingTitles.has(tpl.title.toLowerCase());
            return `
              <div class="rounded-2xl border border-white/12 bg-black/35 p-3.5 flex flex-col justify-between gap-3">
                <div class="space-y-2">
                  <div class="flex items-start gap-2.5">
                    <span class="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${theme.badge}">
                      ${ICONS[tpl.icon] || ICONS.checklist}
                    </span>
                    <div class="min-w-0">
                      <div class="text-xs sm:text-sm font-bold text-white leading-snug">${esc(tpl.title)}</div>
                      <div class="text-[10px] text-white/50 mt-0.5">${esc(tpl.desc)}</div>
                    </div>
                  </div>
                  <div class="flex flex-wrap gap-1 pt-0.5">
                    ${tpl.items.slice(0, 3).map((it) => `
                      <span class="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] text-white/75 truncate max-w-[165px]">
                        ${esc(it.text)}
                      </span>
                    `).join('')}
                    ${tpl.items.length > 3 ? `<span class="px-2 py-0.5 rounded-full text-[10px] text-white/45">+${tpl.items.length - 3} more</span>` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  data-apply-template="${esc(tpl.id)}"
                  class="w-full py-1.5 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    alreadyAdded
                      ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-gradient-to-r from-orange-500/85 to-sky-500/85 hover:from-orange-400 hover:to-sky-400 text-white shadow-sm'
                  }"
                >${alreadyAdded ? 'Added · Add Again' : `+ Add (${tpl.items.length} items)`}</button>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `,
    footerButtons: [{ label: 'Done', onClick: closeModal }]
  });

  document.querySelectorAll('[data-apply-template]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = CHECKLIST_TEMPLATES.find((t) => t.id === btn.dataset.applyTemplate);
      if (!tpl) return;

      const travelers = Array.isArray(state.budget?.travelers) ? state.budget.travelers : [];
      const babyTrv = tpl.id === 'tpl-baby'
        ? travelers.find((t) => t.group === 'infant' || t.group === 'kid')
        : null;

      state.checklists.push({
        id: uid('chkgrp'),
        title: tpl.title,
        icon: tpl.icon,
        theme: tpl.theme,
        items: tpl.items.map((it) => ({
          id: uid('c'),
          text: it.text,
          done: false,
          qty: it.qty || 1,
          priority: Boolean(it.priority),
          travelerId: babyTrv ? babyTrv.id : ''
        }))
      });

      renderChecklist();
      scheduleCloudSave();
      showToast(`Added "${tpl.title}" checklist!`);
      btn.textContent = 'Added ✓';
      btn.className = 'w-full py-1.5 px-3 rounded-xl text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 cursor-pointer';
    });
  });
}