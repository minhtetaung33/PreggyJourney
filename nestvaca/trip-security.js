import {
  ICONS,
  appStore,
  plannerHooks,
  esc,
  showToast,
  openModal,
  closeModal,
  scheduleCloudSave
} from './trip-planner.js';

/**
 * ============================================================================
 * PURE BROWSER SHA-256 HASHING (WebCrypto Primary + Deterministic JS Fallback)
 * ============================================================================
 */
function sha256FallbackHex(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words = [];
  const asciiBitLength = ascii.length * 8;

  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

function generateSalt() {
  try {
    const bytes = new Uint8Array(12);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch (err) {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
}

async function hashSecretWithSalt(secret, salt) {
  // Preserve v1 prefix so previously saved PINs/Passwords stay 100% compatible after rebrand
  const payload = `nestify-lock-v1::${String(salt || '')}::${String(secret || '')}`;
  try {
    if (window.crypto?.subtle && typeof TextEncoder !== 'undefined') {
      const data = new TextEncoder().encode(payload);
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (err) {
    // Fall through to pure JS SHA-256
  }
  return sha256FallbackHex(unescape(encodeURIComponent(payload)));
}

/**
 * ============================================================================
 * LOCK STATE HELPERS & NORMALIZATION
 * ============================================================================
 */
export const PROTECTED_TABS = new Set(['schedule', 'mapify', 'booki', 'budget', 'checklist']);

export function normalizeAppLock(raw) {
  if (!raw || typeof raw !== 'object' || !raw.enabled || !raw.hash || !raw.salt) {
    return null;
  }
  return {
    enabled: true,
    mode: raw.mode === 'password' ? 'password' : 'pin',
    salt: String(raw.salt),
    hash: String(raw.hash),
    updatedAt: Number(raw.updatedAt) || Date.now()
  };
}

export function isAppLockEnabled() {
  return Boolean(appStore.appLock?.enabled && appStore.appLock?.hash && appStore.appLock?.salt);
}

export function isAppCurrentlyLocked() {
  return isAppLockEnabled() && !appStore.isAppUnlocked;
}

export function isTabProtected(tabKey) {
  return PROTECTED_TABS.has(String(tabKey || '').toLowerCase());
}

/**
 * Update Top-Bar Lock Icon, Status Dot & Protected Tab Lock Badges
 */
export function updateLockUiIndicators() {
  const enabled = isAppLockEnabled();
  const locked = isAppCurrentlyLocked();

  const btn = document.getElementById('appLockBtn');
  const iconEl = document.getElementById('appLockIcon');
  const dotEl = document.getElementById('appLockDot');

  if (btn) {
    btn.classList.toggle('is-locked', locked);
    btn.classList.toggle('is-unlocked', enabled && !locked);
    btn.title = locked
      ? 'Locked · Click to unlock NestVaca tabs'
      : enabled
        ? 'Unlocked for this session · Click to Lock Now or manage PIN/Password'
        : 'Set optional PIN or Password lock';
    btn.setAttribute('aria-label', btn.title);
  }

  if (iconEl) {
    iconEl.innerHTML = locked ? ICONS.lock : ICONS.unlock;
  }

  if (dotEl) {
    if (!enabled) {
      dotEl.classList.add('hidden');
    } else {
      dotEl.classList.remove('hidden');
      dotEl.className = locked
        ? 'absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#141925] bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
        : 'absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#141925] bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]';
    }
  }

  // Show small amber padlocks on protected desktop tabs & mobile dock icons while locked
  document.querySelectorAll('[data-tab-lock-icon]').forEach((el) => {
    el.classList.toggle('hidden', !locked);
  });
  document.querySelectorAll('[data-dock-lock-icon]').forEach((el) => {
    el.classList.toggle('hidden', !locked);
  });
  document.querySelectorAll('[data-protected-tab]').forEach((tabEl) => {
    tabEl.classList.toggle('is-locked-tab', locked);
  });
}

/**
 * Lock Protected Tabs Immediately & Return Safely to Dashboard
 */
export function lockAppNow({ silent = false } = {}) {
  if (!isAppLockEnabled()) return;
  appStore.isAppUnlocked = false;
  updateLockUiIndicators();

  if (isTabProtected(appStore.activeTab)) {
    plannerHooks.setActiveTab('dashboard', { force: true });
  }
  if (!silent) {
    showToast('NestVaca locked · Dashboard-only view active');
  }
}

/**
 * Gate Any Protected Tab or Action Behind the Optional PIN / Password
 */
export function requireUnlock(onUnlocked, options = {}) {
  if (!isAppCurrentlyLocked()) {
    if (typeof onUnlocked === 'function') onUnlocked();
    return true;
  }

  openUnlockModal({
    title: options.title || 'Unlock NestVaca',
    reason: options.reason || 'Enter your PIN or Password to access Schedule, Mapify, Booki, Budget & Checklist.',
    onUnlocked
  });
  return false;
}

/**
 * ============================================================================
 * MODAL 1: UNLOCK PROMPT (Appears When Clicking Locked Tabs or Dashboard Links)
 * ============================================================================
 */
export function openUnlockModal({
  title = 'Unlock NestVaca',
  reason = 'Enter your passcode to continue.',
  onUnlocked = null
} = {}) {
  const lockCfg = appStore.appLock;
  if (!lockCfg?.enabled) {
    if (typeof onUnlocked === 'function') onUnlocked();
    return;
  }

  const isPin = lockCfg.mode === 'pin';
  const inpCls =
    'w-full rounded-2xl border border-white/18 bg-black/50 pl-4 pr-11 py-3 text-base text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition-all';

  openModal({
    title,
    bodyHtml: `
      <div class="space-y-4 py-1">
        <div class="flex flex-col items-center text-center space-y-2.5">
          <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500/25 via-orange-500/20 to-sky-500/25 border border-amber-400/40 flex items-center justify-center text-amber-300 shadow-lg shadow-amber-950/40">
            <span class="scale-125">${ICONS.lock}</span>
          </div>
          <div class="space-y-1">
            <h4 class="text-base font-bold text-white">${isPin ? 'PIN Required' : 'Password Required'}</h4>
            <p class="text-xs text-white/65 max-w-sm leading-relaxed">${esc(reason)}</p>
          </div>
        </div>

        <div id="unlockInputWrap" class="space-y-2">
          <div class="relative">
            <input
              id="unlockSecretInput"
              type="password"
              autocomplete="off"
              ${isPin ? 'inputmode="numeric" pattern="[0-9]*"' : ''}
              placeholder="${isPin ? 'Enter your PIN' : 'Enter your password'}"
              class="${inpCls} ${isPin ? 'text-center text-lg font-bold tracking-[0.35em]' : ''}"
            />
            <button
              id="unlockToggleVisBtn"
              type="button"
              aria-label="Show or hide passcode"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl text-white/55 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >${ICONS.eye}</button>
          </div>
          <div id="unlockErrorMsg" class="hidden text-center text-xs font-semibold text-rose-300"></div>
        </div>

        <p class="text-[11px] text-center text-white/45">
          You can still browse the Dashboard &amp; switch Trip Dashboards without unlocking.
        </p>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        id: 'unlockSubmitBtn',
        label: 'Unlock',
        variant: 'primary',
        onClick: () => verifyAndUnlock()
      }
    ]
  });

  const inputEl = document.getElementById('unlockSecretInput');
  const wrapEl = document.getElementById('unlockInputWrap');
  const errEl = document.getElementById('unlockErrorMsg');
  const visBtn = document.getElementById('unlockToggleVisBtn');

  visBtn?.addEventListener('click', () => {
    if (!inputEl) return;
    const isHidden = inputEl.type === 'password';
    inputEl.type = isHidden ? 'text' : 'password';
    visBtn.innerHTML = isHidden ? ICONS.eyeOff : ICONS.eye;
    inputEl.focus();
  });

  if (isPin) {
    inputEl?.addEventListener('input', () => {
      inputEl.value = inputEl.value.replace(/\D/g, '').slice(0, 12);
    });
  }

  let checking = false;
  async function verifyAndUnlock() {
    if (checking || !inputEl) return;
    const raw = inputEl.value;
    if (!raw) {
      if (errEl) {
        errEl.textContent = `Please enter your ${isPin ? 'PIN' : 'password'}.`;
        errEl.classList.remove('hidden');
      }
      inputEl.focus();
      return;
    }

    checking = true;
    const computed = await hashSecretWithSalt(raw, lockCfg.salt);
    checking = false;

    if (computed === lockCfg.hash) {
      appStore.isAppUnlocked = true;
      updateLockUiIndicators();
      closeModal();
      showToast('NestVaca unlocked for this session');
      if (typeof onUnlocked === 'function') {
        onUnlocked();
      }
    } else {
      if (errEl) {
        errEl.textContent = `Incorrect ${isPin ? 'PIN' : 'password'}. Please try again.`;
        errEl.classList.remove('hidden');
      }
      if (wrapEl) {
        wrapEl.classList.remove('lock-shake');
        void wrapEl.offsetWidth;
        wrapEl.classList.add('lock-shake');
      }
      inputEl.value = '';
      inputEl.focus();
    }
  }

  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      verifyAndUnlock();
    }
  });

  setTimeout(() => inputEl?.focus(), 90);
}

/**
 * ============================================================================
 * MODAL 2: SECURITY SETTINGS (Set, Lock Now, Change, or Remove PIN / Password)
 * ============================================================================
 */
export function openSecuritySettingsModal() {
  const enabled = isAppLockEnabled();

  // If lock is active & currently locked, unlock first then open settings
  if (enabled && isAppCurrentlyLocked()) {
    openUnlockModal({
      title: 'Unlock NestVaca',
      reason: 'Enter your PIN or Password to unlock all tabs or manage your lock settings.',
      onUnlocked: () => {
        // Unlocked! User is now free to browse or click the lock icon again to manage
      }
    });
    return;
  }

  // CASE A: No Lock Set Yet -> Create Optional PIN or Password
  if (!enabled) {
    openCreateOrChangeLockModal({ isChanging: false });
    return;
  }

  // CASE B: Lock Is Enabled & Currently Unlocked -> Manage Lock Options
  const isPin = appStore.appLock?.mode === 'pin';
  openModal({
    title: 'NestVaca Lock Settings',
    bodyHtml: `
      <div class="space-y-4">
        <div class="rounded-2xl bg-emerald-500/12 border border-emerald-400/35 p-4 flex items-center gap-3">
          <span class="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            ${ICONS.shieldCheck}
          </span>
          <div class="min-w-0">
            <div class="text-sm font-bold text-white">
              ${isPin ? 'Numeric PIN Active' : 'Password Protection Active'}
            </div>
            <p class="text-[11px] text-white/65 leading-relaxed mt-0.5">
              Unlocked for this visit. Refreshing the page or clicking <strong>Lock Now</strong> returns to Dashboard-only mode.
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-2">
          <button
            id="secLockNowBtn"
            type="button"
            class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/40 text-left transition-all cursor-pointer"
          >
            <div class="flex items-center gap-2.5">
              <span class="text-amber-300">${ICONS.lock}</span>
              <div>
                <div class="text-xs sm:text-sm font-bold text-white">Lock Now</div>
                <div class="text-[11px] text-white/60">Switch to Dashboard-only mode immediately</div>
              </div>
            </div>
            <span class="text-amber-200 text-xs font-bold">→</span>
          </button>

          <button
            id="secChangeBtn"
            type="button"
            class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/[0.06] hover:bg-sky-500/20 border border-white/12 hover:border-sky-400/40 text-left transition-all cursor-pointer"
          >
            <div class="flex items-center gap-2.5">
              <span class="text-sky-300">${ICONS.edit}</span>
              <div>
                <div class="text-xs sm:text-sm font-bold text-white">Change PIN / Password</div>
                <div class="text-[11px] text-white/60">Switch between PIN and Password or pick a new one</div>
              </div>
            </div>
            <span class="text-white/50 text-xs font-bold">→</span>
          </button>

          <button
            id="secRemoveBtn"
            type="button"
            class="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-rose-500/10 hover:bg-rose-500/22 border border-rose-400/30 text-left transition-all cursor-pointer"
          >
            <div class="flex items-center gap-2.5">
              <span class="text-rose-300">${ICONS.trash}</span>
              <div>
                <div class="text-xs sm:text-sm font-bold text-rose-100">Remove Lock</div>
                <div class="text-[11px] text-rose-200/70">Make all tabs open without a PIN or Password</div>
              </div>
            </div>
            <span class="text-rose-300 text-xs font-bold">→</span>
          </button>
        </div>
      </div>
    `,
    footerButtons: [{ label: 'Done', onClick: closeModal }]
  });

  document.getElementById('secLockNowBtn')?.addEventListener('click', () => {
    closeModal();
    lockAppNow();
  });

  document.getElementById('secChangeBtn')?.addEventListener('click', () => {
    openCreateOrChangeLockModal({ isChanging: true });
  });

  document.getElementById('secRemoveBtn')?.addEventListener('click', () => {
    openRemoveLockModal();
  });
}

function openCreateOrChangeLockModal({ isChanging = false } = {}) {
  let mode = appStore.appLock?.mode === 'password' ? 'password' : 'pin';
  const inpCls =
    'w-full rounded-xl border border-white/15 bg-black/45 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/45 transition-all';

  openModal({
    title: isChanging ? 'Change PIN / Password' : 'Add Optional PIN or Password',
    bodyHtml: `
      <div class="space-y-4">
        <div class="rounded-2xl bg-sky-500/10 border border-sky-400/25 p-3.5 text-xs text-sky-100/90 leading-relaxed">
          <strong class="text-white">No account needed.</strong> When enabled, visitors can view your <strong>Dashboard</strong> and switch <strong>Trip Dashboards</strong>, while <strong>Schedule, Mapify, Booki, Budget &amp; Checklist</strong> stay protected behind your code (and lock automatically on page refresh).
        </div>

        ${isChanging ? `
          <div>
            <label class="block text-xs font-semibold text-white/65 mb-1">Current ${appStore.appLock?.mode === 'pin' ? 'PIN' : 'Password'}</label>
            <input id="secCurrentInput" type="password" autocomplete="off" ${appStore.appLock?.mode === 'pin' ? 'inputmode="numeric"' : ''} placeholder="Enter current passcode" class="${inpCls}" />
          </div>
        ` : ''}

        <div>
          <label class="block text-xs font-semibold text-white/65 mb-1.5">Lock Style</label>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" data-sec-mode="pin" class="py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all">
              Numeric PIN (4–12 digits)
            </button>
            <button type="button" data-sec-mode="password" class="py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all">
              Password (4+ chars)
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label id="secNewLabel" class="block text-xs font-semibold text-white/65 mb-1">New PIN</label>
            <input id="secNewInput" type="password" autocomplete="new-password" placeholder="e.g. 2468" class="${inpCls}" />
          </div>
          <div>
            <label id="secConfirmLabel" class="block text-xs font-semibold text-white/65 mb-1">Confirm PIN</label>
            <input id="secConfirmInput" type="password" autocomplete="new-password" placeholder="Re-enter PIN" class="${inpCls}" />
          </div>
        </div>

        <label class="inline-flex items-center gap-2 text-xs text-white/70 cursor-pointer select-none">
          <input id="secLockImmediatelyChk" type="checkbox" checked class="w-4 h-4 rounded accent-sky-400 cursor-pointer" />
          <span>Lock protected tabs immediately after saving</span>
        </label>

        <div id="secFormError" class="hidden text-xs font-semibold text-rose-300"></div>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: isChanging ? 'Update Lock' : 'Enable Lock',
        variant: 'primary',
        onClick: () => submitSaveLock()
      }
    ]
  });

  const curInp = document.getElementById('secCurrentInput');
  const newInp = document.getElementById('secNewInput');
  const confInp = document.getElementById('secConfirmInput');
  const newLbl = document.getElementById('secNewLabel');
  const confLbl = document.getElementById('secConfirmLabel');
  const errEl = document.getElementById('secFormError');
  const lockNowChk = document.getElementById('secLockImmediatelyChk');

  function syncModeUi() {
    const isPin = mode === 'pin';
    document.querySelectorAll('[data-sec-mode]').forEach((btn) => {
      const active = btn.dataset.secMode === mode;
      btn.className = active
        ? 'py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all bg-sky-500/24 border-sky-400/55 text-white ring-1 ring-white/30'
        : 'py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-all bg-black/35 border-white/12 text-white/60 hover:text-white hover:bg-white/10';
    });

    if (newLbl) newLbl.textContent = isPin ? 'New PIN' : 'New Password';
    if (confLbl) confLbl.textContent = isPin ? 'Confirm PIN' : 'Confirm Password';
    if (newInp) {
      newInp.placeholder = isPin ? '4–12 numbers (e.g. 2468)' : 'At least 4 characters';
      newInp.setAttribute('inputmode', isPin ? 'numeric' : 'text');
      if (isPin) newInp.value = newInp.value.replace(/\D/g, '').slice(0, 12);
    }
    if (confInp) {
      confInp.placeholder = isPin ? 'Re-enter PIN' : 'Re-enter password';
      confInp.setAttribute('inputmode', isPin ? 'numeric' : 'text');
      if (isPin) confInp.value = confInp.value.replace(/\D/g, '').slice(0, 12);
    }
  }

  document.querySelectorAll('[data-sec-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.secMode;
      syncModeUi();
      newInp?.focus();
    });
  });

  [newInp, confInp].forEach((el) => {
    el?.addEventListener('input', () => {
      if (mode === 'pin') {
        el.value = el.value.replace(/\D/g, '').slice(0, 12);
      }
    });
  });

  async function submitSaveLock() {
    const showErr = (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      }
    };

    if (isChanging && appStore.appLock?.hash) {
      const currentVal = curInp?.value || '';
      if (!currentVal) return showErr('Enter your current passcode first.');
      const curHash = await hashSecretWithSalt(currentVal, appStore.appLock.salt);
      if (curHash !== appStore.appLock.hash) {
        return showErr('Current passcode does not match.');
      }
    }

    const val = newInp?.value || '';
    const conf = confInp?.value || '';

    if (mode === 'pin') {
      if (!/^\d{4,12}$/.test(val)) {
        return showErr('PIN must be 4 to 12 digits (numbers only).');
      }
    } else if (val.length < 4) {
      return showErr('Password must be at least 4 characters long.');
    }

    if (val !== conf) {
      return showErr(`${mode === 'pin' ? 'PINs' : 'Passwords'} do not match.`);
    }

    const salt = generateSalt();
    const hash = await hashSecretWithSalt(val, salt);

    appStore.appLock = {
      enabled: true,
      mode,
      salt,
      hash,
      updatedAt: Date.now()
    };

    const shouldLockNow = Boolean(lockNowChk?.checked);
    appStore.isAppUnlocked = !shouldLockNow;

    closeModal();
    updateLockUiIndicators();
    scheduleCloudSave();

    if (shouldLockNow) {
      if (isTabProtected(appStore.activeTab)) {
        plannerHooks.setActiveTab('dashboard', { force: true });
      }
      showToast(`${mode === 'pin' ? 'PIN' : 'Password'} saved & NestVaca locked`);
    } else {
      showToast(`${mode === 'pin' ? 'PIN' : 'Password'} enabled (locks automatically on refresh)`);
    }
  }

  confInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitSaveLock();
    }
  });

  syncModeUi();
  setTimeout(() => (curInp || newInp)?.focus(), 90);
}

function openRemoveLockModal() {
  const lockCfg = appStore.appLock;
  if (!lockCfg?.enabled) return closeModal();
  const isPin = lockCfg.mode === 'pin';

  openModal({
    title: 'Remove PIN / Password Lock',
    bodyHtml: `
      <div class="space-y-3.5">
        <p class="text-xs text-white/70 leading-relaxed">
          Enter your current ${isPin ? 'PIN' : 'password'} to turn off the lock. All tabs will open freely without a passcode.
        </p>
        <div>
          <input
            id="secRemoveVerifyInput"
            type="password"
            autocomplete="off"
            ${isPin ? 'inputmode="numeric"' : ''}
            placeholder="Enter current ${isPin ? 'PIN' : 'password'}"
            class="w-full rounded-xl border border-white/15 bg-black/45 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-rose-400/50"
          />
        </div>
        <div id="secRemoveError" class="hidden text-xs font-semibold text-rose-300"></div>
      </div>
    `,
    footerButtons: [
      { label: 'Cancel', onClick: closeModal },
      {
        label: 'Remove Lock',
        variant: 'danger',
        onClick: async () => {
          const inp = document.getElementById('secRemoveVerifyInput');
          const err = document.getElementById('secRemoveError');
          const raw = inp?.value || '';
          const hash = await hashSecretWithSalt(raw, lockCfg.salt);
          if (hash !== lockCfg.hash) {
            if (err) {
              err.textContent = `Incorrect ${isPin ? 'PIN' : 'password'}.`;
              err.classList.remove('hidden');
            }
            inp?.focus();
            return;
          }
          appStore.appLock = null;
          appStore.isAppUnlocked = false;
          closeModal();
          updateLockUiIndicators();
          scheduleCloudSave();
          showToast('PIN / Password lock removed');
        }
      }
    ]
  });

  setTimeout(() => document.getElementById('secRemoveVerifyInput')?.focus(), 90);
}