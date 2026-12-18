import {
  appStore,
  plannerHooks,
  uid,
  esc,
  resolveCategoryKey,
  getAllCategories,
  getCategoryMeta
} from './trip-planner.js';

/**
 * ============================================================================
 * GLOBAL + CUSTOM CURRENCY REGISTRY & MULTI-COUNTRY LIVE FX ENGINE
 * ============================================================================
 */
export const CURRENCY_META = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', decimals: 2 },
  MXN: { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', decimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  NZD: { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', decimals: 2 },
  CHF: { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc', decimals: 2 },
  KRW: { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0 },
  THB: { code: 'THB', symbol: '฿', name: 'Thai Baht', decimals: 2 },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  HKD: { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', decimals: 2 },
  TWD: { code: 'TWD', symbol: 'NT$', name: 'Taiwan Dollar', decimals: 0 },
  CNY: { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', decimals: 2 },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  PHP: { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimals: 2 },
  VND: { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', decimals: 0 },
  BRL: { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2 },
  AED: { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', decimals: 2 }
};

// Baseline USD rates used only until live FX response returns or while offline
const FALLBACK_USD_RATES = {
  USD: 1, EUR: 0.92, GBP: 0.79, JPY: 152, CAD: 1.38, MXN: 19.5, AUD: 1.53,
  NZD: 1.66, CHF: 0.88, KRW: 1380, THB: 34.5, SGD: 1.34, HKD: 7.78,
  TWD: 32.1, CNY: 7.22, INR: 84.2, PHP: 58.0, VND: 25300, BRL: 5.7, AED: 3.67
};

const DESTINATION_CURRENCY_HINTS = [
  { regex: /\b(japan|tokyo|kyoto|osaka|sapporo|hiroshima|okinawa|fukuoka)\b/i, code: 'JPY', label: 'Japan' },
  { regex: /\b(france|paris|italy|rome|milan|venice|spain|madrid|barcelona|germany|berlin|munich|netherlands|amsterdam|portugal|lisbon|greece|athens|austria|vienna|ireland|dublin)\b/i, code: 'EUR', label: 'Europe' },
  { regex: /\b(united kingdom|england|london|scotland|edinburgh|manchester|wales)\b/i, code: 'GBP', label: 'United Kingdom' },
  { regex: /\b(canada|vancouver|toronto|montreal|banff|calgary|quebec|whistler)\b/i, code: 'CAD', label: 'Canada' },
  { regex: /\b(mexico|cancun|cabo|tulum|mexico city|puerto vallarta|oaxaca|tijuana|ensenada)\b/i, code: 'MXN', label: 'Mexico' },
  { regex: /\b(australia|sydney|melbourne|brisbane|perth|gold coast)\b/i, code: 'AUD', label: 'Australia' },
  { regex: /\b(new zealand|auckland|queenstown|wellington)\b/i, code: 'NZD', label: 'New Zealand' },
  { regex: /\b(switzerland|zurich|geneva|interlaken|lucerne|zermatt)\b/i, code: 'CHF', label: 'Switzerland' },
  { regex: /\b(south korea|korea|seoul|busan|jeju)\b/i, code: 'KRW', label: 'South Korea' },
  { regex: /\b(thailand|bangkok|phuket|chiang mai|krabi)\b/i, code: 'THB', label: 'Thailand' },
  { regex: /\b(singapore)\b/i, code: 'SGD', label: 'Singapore' },
  { regex: /\b(hong kong)\b/i, code: 'HKD', label: 'Hong Kong' },
  { regex: /\b(taiwan|taipei)\b/i, code: 'TWD', label: 'Taiwan' },
  { regex: /\b(china|beijing|shanghai|shenzhen)\b/i, code: 'CNY', label: 'China' },
  { regex: /\b(india|mumbai|delhi|goa|jaipur)\b/i, code: 'INR', label: 'India' },
  { regex: /\b(philippines|manila|cebu|boracay|palawan)\b/i, code: 'PHP', label: 'Philippines' },
  { regex: /\b(vietnam|hanoi|ho chi minh|da nang|phu quoc)\b/i, code: 'VND', label: 'Vietnam' },
  { regex: /\b(brazil|rio de janeiro|sao paulo)\b/i, code: 'BRL', label: 'Brazil' },
  { regex: /\b(dubai|abu dhabi|united arab emirates|uae)\b/i, code: 'AED', label: 'UAE' }
];

export const TRAVELER_COLORS = {
  sky: { label: 'Sky', chip: 'bg-sky-500/20 border-sky-400/45 text-sky-200', avatar: 'from-sky-400 to-blue-500', ring: 'border-sky-300/65', dot: 'bg-sky-400' },
  orange: { label: 'Sunset', chip: 'bg-orange-500/20 border-orange-400/45 text-orange-200', avatar: 'from-orange-400 to-amber-500', ring: 'border-orange-300/65', dot: 'bg-orange-400' },
  emerald: { label: 'Mint', chip: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200', avatar: 'from-emerald-400 to-teal-500', ring: 'border-emerald-300/65', dot: 'bg-emerald-400' },
  rose: { label: 'Rose', chip: 'bg-rose-500/20 border-rose-400/45 text-rose-200', avatar: 'from-rose-400 to-pink-500', ring: 'border-rose-300/65', dot: 'bg-rose-400' },
  violet: { label: 'Violet', chip: 'bg-violet-500/20 border-violet-400/45 text-violet-200', avatar: 'from-violet-400 to-fuchsia-500', ring: 'border-violet-300/65', dot: 'bg-violet-400' },
  amber: { label: 'Gold', chip: 'bg-amber-500/20 border-amber-400/45 text-amber-200', avatar: 'from-amber-400 to-yellow-500', ring: 'border-amber-300/65', dot: 'bg-amber-400' }
};

export const TRAVELER_GROUPS = {
  adult: { label: 'Adult', sub: '18+ yrs', badge: 'bg-sky-500/18 border-sky-400/35 text-sky-200' },
  kid: { label: 'Kid', sub: '3–17 yrs', badge: 'bg-amber-500/18 border-amber-400/35 text-amber-200' },
  infant: { label: 'Infant', sub: 'Under 3', badge: 'bg-rose-500/18 border-rose-400/35 text-rose-200' }
};

/**
 * ============================================================================
 * 12 CUTE KAWAII TRAVELER AVATARS (Paired with Badge Colors Everywhere)
 * ============================================================================
 */
export const TRAVELER_AVATARS = {
  bear: {
    key: 'bear',
    label: 'Honey Bear',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <circle cx="10.2" cy="11.2" r="4.3" fill="#b46934"/>
      <circle cx="25.8" cy="11.2" r="4.3" fill="#b46934"/>
      <circle cx="10.2" cy="11.2" r="2.2" fill="#f5cfa0"/>
      <circle cx="25.8" cy="11.2" r="2.2" fill="#f5cfa0"/>
      <ellipse cx="18" cy="20.4" rx="11.4" ry="10.4" fill="#c97d42"/>
      <path d="M12.5 12.2c3-1.4 8-1.4 11 0" stroke="rgba(255,255,255,0.28)" stroke-width="1.3" stroke-linecap="round"/>
      <ellipse cx="18" cy="23.2" rx="5.2" ry="3.8" fill="#fae3c6"/>
      <circle cx="13.4" cy="19.1" r="1.55" fill="#1e1b24"/>
      <circle cx="22.6" cy="19.1" r="1.55" fill="#1e1b24"/>
      <circle cx="13.95" cy="18.55" r="0.52" fill="#ffffff"/>
      <circle cx="23.15" cy="18.55" r="0.52" fill="#ffffff"/>
      <ellipse cx="10.5" cy="21.8" rx="1.9" ry="1.1" fill="#fb7185" fill-opacity="0.5"/>
      <ellipse cx="25.5" cy="21.8" rx="1.9" ry="1.1" fill="#fb7185" fill-opacity="0.5"/>
      <ellipse cx="18" cy="21.5" rx="1.65" ry="1.15" fill="#451a03"/>
      <path d="M16.2 23.6c.9.9 2.7.9 3.6 0" stroke="#451a03" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`
  },
  cat: {
    key: 'cat',
    label: 'Mochi Cat',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <path d="M8.5 16.5 9.8 7.5 16.2 12.5Z" fill="#fff3e6" stroke="#f3d2b3" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M27.5 16.5 26.2 7.5 19.8 12.5Z" fill="#fff3e6" stroke="#f3d2b3" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M10.1 14.5 10.9 9.7 14.5 12.6Z" fill="#fda4af"/>
      <path d="M25.9 14.5 25.1 9.7 21.5 12.6Z" fill="#fda4af"/>
      <ellipse cx="18" cy="20.6" rx="11.4" ry="10.1" fill="#fff7ed"/>
      <path d="M15.8 11.2v2.4M18 10.7v2.9M20.2 11.2v2.4" stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
      <circle cx="13.5" cy="19.8" r="1.55" fill="#1e1b24"/>
      <circle cx="22.5" cy="19.8" r="1.55" fill="#1e1b24"/>
      <circle cx="14.05" cy="19.25" r="0.52" fill="#ffffff"/>
      <circle cx="23.05" cy="19.25" r="0.52" fill="#ffffff"/>
      <ellipse cx="10.4" cy="22.1" rx="1.9" ry="1.05" fill="#fb7185" fill-opacity="0.52"/>
      <ellipse cx="25.6" cy="22.1" rx="1.9" ry="1.05" fill="#fb7185" fill-opacity="0.52"/>
      <path d="M16.9 21.5h2.2l-1.1 1.15-1.1-1.15Z" fill="#f472b6"/>
      <path d="M15.5 23.4c.7.9 1.9.8 2.5-.1.6.9 1.8 1 2.5.1" stroke="#475569" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M7.2 20.6h2.6M7.4 22.8h2.4M26.2 20.6h2.6M26.2 22.8h2.4" stroke="#cbd5e1" stroke-width="1.05" stroke-linecap="round"/>
    </svg>`
  },
  dog: {
    key: 'dog',
    label: 'Shiba Pup',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <path d="M8.8 16.2 10.4 7.8 16 12.6Z" fill="#e69b4c" stroke="#c97d32" stroke-width="0.8" stroke-linejoin="round"/>
      <path d="M27.2 16.2 25.6 7.8 20 12.6Z" fill="#e69b4c" stroke="#c97d32" stroke-width="0.8" stroke-linejoin="round"/>
      <path d="M10.4 14.3 11.4 10 14.4 12.6Z" fill="#fef3c7"/>
      <path d="M25.6 14.3 24.6 10 21.6 12.6Z" fill="#fef3c7"/>
      <ellipse cx="18" cy="20.6" rx="11.5" ry="10.2" fill="#f2a65a"/>
      <path d="M8.5 23.2c1.2-3.3 4.8-4.4 9.5-3.3 4.7-1.1 8.3 0 9.5 3.3-1.6 4.7-5.5 7.5-9.5 7.5s-7.9-2.8-9.5-7.5Z" fill="#fffbeb"/>
      <circle cx="14.3" cy="15.8" r="1.05" fill="#fef3c7"/>
      <circle cx="21.7" cy="15.8" r="1.05" fill="#fef3c7"/>
      <circle cx="13.4" cy="19.3" r="1.55" fill="#1e1b24"/>
      <circle cx="22.6" cy="19.3" r="1.55" fill="#1e1b24"/>
      <circle cx="13.95" cy="18.75" r="0.52" fill="#ffffff"/>
      <circle cx="23.15" cy="18.75" r="0.52" fill="#ffffff"/>
      <ellipse cx="10.6" cy="22.2" rx="1.85" ry="1.05" fill="#fb7185" fill-opacity="0.48"/>
      <ellipse cx="25.4" cy="22.2" rx="1.85" ry="1.05" fill="#fb7185" fill-opacity="0.48"/>
      <ellipse cx="18" cy="21.6" rx="1.75" ry="1.2" fill="#292524"/>
      <path d="M15.8 23.8c1.1 1.2 3.3 1.2 4.4 0" stroke="#292524" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M17.1 24.7c.3 1.2 1.5 1.2 1.8 0" fill="#fb7185"/>
    </svg>`
  },
  bunny: {
    key: 'bunny',
    label: 'Cloud Bunny',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <ellipse cx="13.2" cy="10.2" rx="3.1" ry="7.4" transform="rotate(-8 13.2 10.2)" fill="#ffffff"/>
      <ellipse cx="22.8" cy="10.2" rx="3.1" ry="7.4" transform="rotate(8 22.8 10.2)" fill="#ffffff"/>
      <ellipse cx="13.3" cy="10.4" rx="1.5" ry="4.9" transform="rotate(-8 13.3 10.4)" fill="#fbcfe8"/>
      <ellipse cx="22.7" cy="10.4" rx="1.5" ry="4.9" transform="rotate(8 22.7 10.4)" fill="#fbcfe8"/>
      <ellipse cx="18" cy="22.1" rx="10.8" ry="9.3" fill="#ffffff"/>
      <circle cx="13.7" cy="21.1" r="1.5" fill="#1e1b24"/>
      <circle cx="22.3" cy="21.1" r="1.5" fill="#1e1b24"/>
      <circle cx="14.2" cy="20.6" r="0.5" fill="#ffffff"/>
      <circle cx="22.8" cy="20.6" r="0.5" fill="#ffffff"/>
      <ellipse cx="10.9" cy="23.4" rx="1.9" ry="1.1" fill="#f9a8d4" fill-opacity="0.65"/>
      <ellipse cx="25.1" cy="23.4" rx="1.9" ry="1.1" fill="#f9a8d4" fill-opacity="0.65"/>
      <ellipse cx="18" cy="22.9" rx="1.3" ry="0.9" fill="#f472b6"/>
      <path d="M16.1 24.6c.7.8 1.5.7 1.9 0 .4.7 1.2.8 1.9 0" stroke="#64748b" stroke-width="1.2" stroke-linecap="round"/>
    </svg>`
  },
  panda: {
    key: 'panda',
    label: 'Bamboo Panda',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <circle cx="10.1" cy="11.2" r="4.1" fill="#1e293b"/>
      <circle cx="25.9" cy="11.2" r="4.1" fill="#1e293b"/>
      <ellipse cx="18" cy="20.5" rx="11.3" ry="10.2" fill="#f8fafc"/>
      <ellipse cx="13.2" cy="19.9" rx="3.2" ry="2.6" transform="rotate(-18 13.2 19.9)" fill="#1e293b"/>
      <ellipse cx="22.8" cy="19.9" rx="3.2" ry="2.6" transform="rotate(18 22.8 19.9)" fill="#1e293b"/>
      <circle cx="13.5" cy="19.6" r="1.05" fill="#ffffff"/>
      <circle cx="22.5" cy="19.6" r="1.05" fill="#ffffff"/>
      <circle cx="13.7" cy="19.6" r="0.5" fill="#0f172a"/>
      <circle cx="22.7" cy="19.6" r="0.5" fill="#0f172a"/>
      <ellipse cx="10.4" cy="23" rx="1.8" ry="1.05" fill="#fb7185" fill-opacity="0.55"/>
      <ellipse cx="25.6" cy="23" rx="1.8" ry="1.05" fill="#fb7185" fill-opacity="0.55"/>
      <ellipse cx="18" cy="22.4" rx="1.6" ry="1.05" fill="#1e293b"/>
      <path d="M16.1 24.4c1 .95 2.8.95 3.8 0" stroke="#1e293b" stroke-width="1.25" stroke-linecap="round"/>
    </svg>`
  },
  fox: {
    key: 'fox',
    label: 'Berry Fox',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <path d="M8.2 17 9.3 6.8 16.2 12.6Z" fill="#ea580c" stroke="#c2410c" stroke-width="0.8" stroke-linejoin="round"/>
      <path d="M27.8 17 26.7 6.8 19.8 12.6Z" fill="#ea580c" stroke="#c2410c" stroke-width="0.8" stroke-linejoin="round"/>
      <path d="M9.9 14.5 10.6 9.3 14.3 12.5Z" fill="#ffedd5"/>
      <path d="M26.1 14.5 25.4 9.3 21.7 12.5Z" fill="#ffedd5"/>
      <ellipse cx="18" cy="20.7" rx="11.4" ry="10" fill="#f97316"/>
      <path d="M7.3 22.1c2.5-1.4 6.4-1.2 10.7 1.6 4.3-2.8 8.2-3 10.7-1.6-1.4 5.1-5.6 8.6-10.7 8.6s-9.3-3.5-10.7-8.6Z" fill="#fff7ed"/>
      <circle cx="13.5" cy="19.3" r="1.5" fill="#1e1b24"/>
      <circle cx="22.5" cy="19.3" r="1.5" fill="#1e1b24"/>
      <circle cx="14.05" cy="18.8" r="0.5" fill="#ffffff"/>
      <circle cx="23.05" cy="18.8" r="0.5" fill="#ffffff"/>
      <ellipse cx="10.7" cy="22.1" rx="1.8" ry="1" fill="#fb7185" fill-opacity="0.48"/>
      <ellipse cx="25.3" cy="22.1" rx="1.8" ry="1" fill="#fb7185" fill-opacity="0.48"/>
      <ellipse cx="18" cy="22.7" rx="1.55" ry="1.1" fill="#1e1b24"/>
      <path d="M16.3 24.8c.9.85 2.5.85 3.4 0" stroke="#1e1b24" stroke-width="1.2" stroke-linecap="round"/>
    </svg>`
  },
  penguin: {
    key: 'penguin',
    label: 'Chilly Penguin',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <ellipse cx="18" cy="19.6" rx="11.2" ry="11.6" fill="#334155"/>
      <path d="M10 21.4c0-4.4 2.4-7.4 4.9-7.4 1.5 0 2.5.9 3.1 2 .6-1.1 1.6-2 3.1-2 2.5 0 4.9 3 4.9 7.4 0 5.4-3.6 8.9-8 8.9s-8-3.5-8-8.9Z" fill="#f8fafc"/>
      <circle cx="13.8" cy="18.9" r="1.5" fill="#0f172a"/>
      <circle cx="22.2" cy="18.9" r="1.5" fill="#0f172a"/>
      <circle cx="14.3" cy="18.4" r="0.5" fill="#ffffff"/>
      <circle cx="22.7" cy="18.4" r="0.5" fill="#ffffff"/>
      <ellipse cx="11.2" cy="21.4" rx="1.75" ry="1.05" fill="#fb7185" fill-opacity="0.55"/>
      <ellipse cx="24.8" cy="21.4" rx="1.75" ry="1.05" fill="#fb7185" fill-opacity="0.55"/>
      <path d="M15.4 20.8c1.5-.8 3.7-.8 5.2 0-.6 1.9-1.7 2.9-2.6 2.9s-2-1-2.6-2.9Z" fill="#fb923c"/>
    </svg>`
  },
  chick: {
    key: 'chick',
    label: 'Sunny Chick',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <path d="M18 9.2c-.3-2.3-1.8-3.5-3.2-2.7 1.3 1.1 1.5 2.4 1.6 3.2.8-2.2 2.4-3.6 4.1-2.6-1 1-1.3 2.1-1.4 2.8" fill="#facc15" stroke="#eab308" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="18" cy="20.6" rx="11.2" ry="10.4" fill="#fde047"/>
      <path d="M12.5 12.6c3-1.3 8-1.3 11 0" stroke="rgba(255,255,255,0.5)" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="13.5" cy="19.5" r="1.55" fill="#1e1b24"/>
      <circle cx="22.5" cy="19.5" r="1.55" fill="#1e1b24"/>
      <circle cx="14.05" cy="19" r="0.52" fill="#ffffff"/>
      <circle cx="23.05" cy="19" r="0.52" fill="#ffffff"/>
      <ellipse cx="10.4" cy="22" rx="1.95" ry="1.15" fill="#fb7185" fill-opacity="0.55"/>
      <ellipse cx="25.6" cy="22" rx="1.95" ry="1.15" fill="#fb7185" fill-opacity="0.55"/>
      <path d="M15.7 21.1c1.3-.7 3.3-.7 4.6 0-.5 1.7-1.4 2.6-2.3 2.6s-1.8-.9-2.3-2.6Z" fill="#fb923c"/>
    </svg>`
  },
  koala: {
    key: 'koala',
    label: 'Cozy Koala',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <circle cx="9.2" cy="15.2" r="5.1" fill="#94a3b8"/>
      <circle cx="26.8" cy="15.2" r="5.1" fill="#94a3b8"/>
      <circle cx="9.4" cy="15.4" r="2.9" fill="#e2e8f0"/>
      <circle cx="26.6" cy="15.4" r="2.9" fill="#e2e8f0"/>
      <ellipse cx="18" cy="20.6" rx="10.5" ry="9.8" fill="#cbd5e1"/>
      <circle cx="13.4" cy="19.6" r="1.45" fill="#0f172a"/>
      <circle cx="22.6" cy="19.6" r="1.45" fill="#0f172a"/>
      <circle cx="13.9" cy="19.1" r="0.48" fill="#ffffff"/>
      <circle cx="23.1" cy="19.1" r="0.48" fill="#ffffff"/>
      <ellipse cx="10.8" cy="22.1" rx="1.75" ry="1.05" fill="#fb7185" fill-opacity="0.48"/>
      <ellipse cx="25.2" cy="22.1" rx="1.75" ry="1.05" fill="#fb7185" fill-opacity="0.48"/>
      <ellipse cx="18" cy="21.4" rx="2.35" ry="3.1" fill="#475569"/>
      <path d="M16.2 25.4c1 .85 2.6.85 3.6 0" stroke="#334155" stroke-width="1.2" stroke-linecap="round"/>
    </svg>`
  },
  frog: {
    key: 'frog',
    label: 'Happy Frog',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <circle cx="12.2" cy="12.4" r="4.3" fill="#4ade80"/>
      <circle cx="23.8" cy="12.4" r="4.3" fill="#4ade80"/>
      <circle cx="12.2" cy="12.4" r="2.3" fill="#ffffff"/>
      <circle cx="23.8" cy="12.4" r="2.3" fill="#ffffff"/>
      <circle cx="12.5" cy="12.5" r="1.25" fill="#0f172a"/>
      <circle cx="23.5" cy="12.5" r="1.25" fill="#0f172a"/>
      <circle cx="12.95" cy="12.05" r="0.42" fill="#ffffff"/>
      <circle cx="23.95" cy="12.05" r="0.42" fill="#ffffff"/>
      <ellipse cx="18" cy="21.8" rx="11.6" ry="9.1" fill="#4ade80"/>
      <ellipse cx="18" cy="24.9" rx="7.6" ry="4.4" fill="#bbf7d0"/>
      <ellipse cx="10.6" cy="21.2" rx="2" ry="1.1" fill="#fb7185" fill-opacity="0.55"/>
      <ellipse cx="25.4" cy="21.2" rx="2" ry="1.1" fill="#fb7185" fill-opacity="0.55"/>
      <path d="M13.6 22.1c2.1 2.2 6.7 2.2 8.8 0" stroke="#14532d" stroke-width="1.45" stroke-linecap="round"/>
    </svg>`
  },
  duck: {
    key: 'duck',
    label: 'Daisy Duck',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <ellipse cx="18" cy="20.4" rx="11.3" ry="10.4" fill="#fffbeb"/>
      <path d="M16.4 10.4c.5-2.1 2.7-2.6 3.4-.6" stroke="#fde68a" stroke-width="2" stroke-linecap="round"/>
      <circle cx="13.4" cy="18.7" r="1.55" fill="#1e1b24"/>
      <circle cx="22.6" cy="18.7" r="1.55" fill="#1e1b24"/>
      <circle cx="13.95" cy="18.2" r="0.52" fill="#ffffff"/>
      <circle cx="23.15" cy="18.2" r="0.52" fill="#ffffff"/>
      <ellipse cx="10.4" cy="21.2" rx="1.9" ry="1.1" fill="#fda4af" fill-opacity="0.62"/>
      <ellipse cx="25.6" cy="21.2" rx="1.9" ry="1.1" fill="#fda4af" fill-opacity="0.62"/>
      <ellipse cx="18" cy="22.4" rx="4.4" ry="2.2" fill="#fb923c"/>
      <path d="M14.7 22.4c1.9.9 4.7.9 6.6 0" stroke="#c2410c" stroke-width="1.05" stroke-linecap="round"/>
    </svg>`
  },
  owl: {
    key: 'owl',
    label: 'Starry Owl',
    svg: `<svg viewBox="0 0 36 36" fill="none" class="w-full h-full">
      <path d="M9.8 13.5 9.2 7.8 14.5 11.2Z" fill="#7c3aed"/>
      <path d="M26.2 13.5 26.8 7.8 21.5 11.2Z" fill="#7c3aed"/>
      <ellipse cx="18" cy="20.3" rx="11.2" ry="10.7" fill="#8b5cf6"/>
      <ellipse cx="18" cy="26.4" rx="6.6" ry="4.2" fill="#ede9fe"/>
      <circle cx="13.6" cy="18.4" r="4.1" fill="#f5f3ff"/>
      <circle cx="22.4" cy="18.4" r="4.1" fill="#f5f3ff"/>
      <circle cx="13.8" cy="18.4" r="1.9" fill="#1e1b4b"/>
      <circle cx="22.2" cy="18.4" r="1.9" fill="#1e1b4b"/>
      <circle cx="14.4" cy="17.7" r="0.65" fill="#ffffff"/>
      <circle cx="22.8" cy="17.7" r="0.65" fill="#ffffff"/>
      <path d="M16.5 20.6h3l-1.5 2.4-1.5-2.4Z" fill="#fbbf24"/>
      <ellipse cx="10.4" cy="22.4" rx="1.6" ry="0.95" fill="#f9a8d4" fill-opacity="0.55"/>
      <ellipse cx="25.6" cy="22.4" rx="1.6" ry="0.95" fill="#f9a8d4" fill-opacity="0.55"/>
    </svg>`
  }
};

const DEFAULT_ADULT_AVATARS = ['bear', 'cat', 'dog', 'owl', 'fox', 'penguin'];
const DEFAULT_KID_AVATARS = ['panda', 'frog', 'fox', 'koala'];
const DEFAULT_INFANT_AVATARS = ['chick', 'bunny', 'duck', 'penguin'];

export function getDefaultTravelerAvatar(group = 'adult', indexHint = 0) {
  const safeIdx = Math.abs(Number(indexHint) || 0);
  if (group === 'infant') return DEFAULT_INFANT_AVATARS[safeIdx % DEFAULT_INFANT_AVATARS.length];
  if (group === 'kid') return DEFAULT_KID_AVATARS[safeIdx % DEFAULT_KID_AVATARS.length];
  return DEFAULT_ADULT_AVATARS[safeIdx % DEFAULT_ADULT_AVATARS.length];
}

function hashStringToIndex(str) {
  const s = String(str || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function resolveTravelerAvatarKey(traveler, indexHint = null) {
  if (traveler?.avatar && TRAVELER_AVATARS[traveler.avatar]) {
    return traveler.avatar;
  }
  const idx = indexHint !== null && indexHint !== undefined
    ? Number(indexHint)
    : hashStringToIndex(traveler?.id || traveler?.name || 'traveler');
  return getDefaultTravelerAvatar(traveler?.group || 'adult', idx);
}

/**
 * Renders a cute framed traveler avatar with their Badge Color gradient
 * Sizes: 'xs' (chips/filters), 'sm' (inline rows), 'md' (breakdown), 'lg' (profile card), 'xl' (modal preview)
 */
export function renderTravelerAvatarHtml(traveler, { size = 'md', extraClass = '' } = {}) {
  const colorMeta = TRAVELER_COLORS[traveler?.color] || TRAVELER_COLORS.sky;
  const avatarKey = resolveTravelerAvatarKey(traveler);
  const avatarMeta = TRAVELER_AVATARS[avatarKey] || TRAVELER_AVATARS.bear;

  const sizeMap = {
    xs: 'w-4 h-4 rounded-full p-[1px] border',
    sm: 'w-6 h-6 rounded-lg p-[1.5px] border',
    md: 'w-8 h-8 rounded-xl p-[2px] border',
    lg: 'w-12 h-12 rounded-2xl p-[3px] border shadow-lg',
    xl: 'w-14 h-14 rounded-2xl p-[3.5px] border shadow-xl'
  };
  const szCls = sizeMap[size] || sizeMap.md;

  return `<span title="${esc(traveler?.name || avatarMeta.label)}" class="inline-flex items-center justify-center bg-gradient-to-br ${colorMeta.avatar} ${colorMeta.ring} shrink-0 overflow-hidden select-none ${szCls} ${extraClass}">${avatarMeta.svg}</span>`;
}

export const VALID_CUSTOM_DECIMALS = [0, 2, 3, 4];

const FX_CACHE_KEY = 'tripos_fx_cache_v1';
const FX_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const fxStore = {
  cacheByBase: new Map(),
  pending: new Map(),
  dismissedSuggestTripId: new Set()
};

function loadFxCache() {
  try {
    const raw = window.localStorage?.getItem(FX_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    Object.entries(parsed).forEach(([base, entry]) => {
      if (entry && entry.rates && now - (entry.fetchedAt || 0) < 7 * 24 * 60 * 60 * 1000) {
        fxStore.cacheByBase.set(base, entry);
      }
    });
  } catch (err) {
    // Ignore storage read errors
  }
}

function saveFxCache() {
  try {
    const entries = Array.from(fxStore.cacheByBase.entries()).slice(-10);
    window.localStorage?.setItem(FX_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch (err) {
    // Ignore storage quota errors
  }
}

loadFxCache();

export function isSuggestBannerDismissed(tripId) {
  return fxStore.dismissedSuggestTripId.has(tripId);
}

export function dismissSuggestBanner(tripId) {
  if (tripId) fxStore.dismissedSuggestTripId.add(tripId);
}

export function sanitizeCustomCurrency(raw) {
  const code = String(raw?.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (code.length < 2) return null;
  const rawSymbol = String(raw?.symbol || code).trim().slice(0, 6);
  const symbol = rawSymbol.length > 2 && !rawSymbol.endsWith(' ') ? `${rawSymbol} ` : (rawSymbol || `${code} `);
  const name = String(raw?.name || `${code} Currency`).trim().slice(0, 40) || code;
  const rawDec = Number(raw?.decimals);
  const decimals = VALID_CUSTOM_DECIMALS.includes(rawDec) ? rawDec : 2;
  const rateRaw = raw?.ratePerHome;
  const ratePerHome = rateRaw !== null && rateRaw !== '' && rateRaw !== undefined && Number(rateRaw) > 0
    ? Number(rateRaw)
    : null;
  return { code, symbol, name, decimals, ratePerHome, isCustom: true };
}

export function getAllCurrencies(budget = appStore.state?.budget) {
  const merged = { ...CURRENCY_META };
  const customs = Array.isArray(budget?.customCurrencies) ? budget.customCurrencies : [];
  customs.forEach((raw) => {
    const c = sanitizeCustomCurrency(raw);
    if (c) merged[c.code] = c;
  });
  return merged;
}

export function getActiveTripCurrencies(budget = appStore.state?.budget) {
  if (!budget) return [];
  const home = String(budget.homeCurrency || 'USD').toUpperCase();
  const all = getAllCurrencies(budget);
  const seen = new Set();
  const list = [];

  const pushCode = (raw) => {
    const c = String(raw || '').toUpperCase().trim();
    if (!c || c === home || seen.has(c) || !all[c]) return;
    seen.add(c);
    list.push(c);
  };

  if (Array.isArray(budget.tripCurrencies)) {
    budget.tripCurrencies.forEach(pushCode);
  }
  if (budget.tripCurrency) {
    pushCode(budget.tripCurrency);
  }
  return list;
}

export function isValidCurrencyCode(code, budget = appStore.state?.budget) {
  const c = String(code || '').toUpperCase().trim();
  if (!c) return false;
  return Boolean(getAllCurrencies(budget)[c]);
}

export function getCurrencyMeta(code, budget = appStore.state?.budget) {
  const c = String(code || 'USD').toUpperCase();
  const all = getAllCurrencies(budget);
  return all[c] || CURRENCY_META.USD;
}

export function getCurrencySymbol(code, budget = appStore.state?.budget) {
  return getCurrencyMeta(code, budget).symbol;
}

export function formatMoney(amount, currencyCode = 'USD', { compact = false, budget = appStore.state?.budget } = {}) {
  const meta = getCurrencyMeta(currencyCode, budget);
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '−' : '';
  const maxFrac = compact && abs >= 100 ? 0 : meta.decimals;
  const minFrac = compact ? 0 : meta.decimals;
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac
  });
  return `${sign}${meta.symbol}${formatted}`;
}

export function getSupportedCurrencyOptionsHtml(
  selectedCode = 'USD',
  { includeNoneLabel = '', budget = appStore.state?.budget, groupTripFirst = true } = {}
) {
  const all = getAllCurrencies(budget);
  const homeCur = String(budget?.homeCurrency || 'USD').toUpperCase();
  const activeTripCurs = getActiveTripCurrencies(budget);

  const renderOpt = (c) =>
    `<option value="${esc(c.code)}" class="bg-slate-900" ${selectedCode === c.code ? 'selected' : ''}>${esc(c.code)} (${esc(c.symbol.trim())}) — ${esc(c.name)}${c.isCustom ? ' ★' : ''}</option>`;

  let html = '';
  if (includeNoneLabel) {
    html += `<option value="" class="bg-slate-900" ${!selectedCode ? 'selected' : ''}>${esc(includeNoneLabel)}</option>`;
  }

  if (groupTripFirst && activeTripCurs.length > 0) {
    const priorityCodes = [homeCur, ...activeTripCurs].filter((code, idx, arr) => all[code] && arr.indexOf(code) === idx);
    const prioritySet = new Set(priorityCodes);
    const rest = Object.values(all).filter((c) => !prioritySet.has(c.code));

    html += `<optgroup label="Active Trip Currencies" class="bg-slate-900 text-sky-300">`;
    html += priorityCodes.map((code) => renderOpt(all[code])).join('');
    html += `</optgroup>`;
    html += `<optgroup label="All Currencies" class="bg-slate-900 text-white/60">`;
    html += rest.map(renderOpt).join('');
    html += `</optgroup>`;
    return html;
  }

  html += Object.values(all).map(renderOpt).join('');
  return html;
}

/**
 * Helper: Rate of `code` per 1 `homeCur` (checks per-currency manual lock, custom rate, live cache, then fallback)
 */
function getRatePerHome(code, homeCur, budget) {
  if (code === homeCur) return { rate: 1, isManual: false, isLive: true, updatedDate: '' };

  const lockedMap = budget?.manualRates && typeof budget.manualRates === 'object' ? budget.manualRates : null;
  if (lockedMap && Number(lockedMap[code]) > 0) {
    return { rate: Number(lockedMap[code]), isManual: true, isLive: false, updatedDate: 'Locked' };
  }

  const primaryTrip = Array.isArray(budget?.tripCurrencies) && budget.tripCurrencies.length > 0
    ? budget.tripCurrencies[0]
    : String(budget?.tripCurrency || '').toUpperCase();
  if (Number(budget?.manualRate) > 0 && primaryTrip && code === primaryTrip) {
    return { rate: Number(budget.manualRate), isManual: true, isLive: false, updatedDate: 'Locked' };
  }

  const all = getAllCurrencies(budget);
  const meta = all[code];
  if (meta?.isCustom && Number(meta.ratePerHome) > 0) {
    return { rate: Number(meta.ratePerHome), isManual: true, isLive: false, updatedDate: 'Custom' };
  }

  const cachedHome = fxStore.cacheByBase.get(homeCur);
  if (cachedHome?.rates?.[code]) {
    return {
      rate: Number(cachedHome.rates[code]),
      isManual: false,
      isLive: true,
      updatedDate: cachedHome.updatedDate || ''
    };
  }

  const fHome = FALLBACK_USD_RATES[homeCur] || 1;
  const fCode = FALLBACK_USD_RATES[code] || 1;
  return { rate: fCode / fHome, isManual: false, isLive: false, updatedDate: 'Est.' };
}

/**
 * Compute exchange rate: 1 `fromCode` = ? `toCode`
 */
export function getEffectiveExchangeRate(fromCode, toCode, budget = appStore.state?.budget) {
  const from = String(fromCode || 'USD').toUpperCase();
  const to = String(toCode || 'USD').toUpperCase();
  if (from === to) return { rate: 1, isManual: false, isLive: true, updatedDate: '' };

  const home = String(budget?.homeCurrency || 'USD').toUpperCase();
  const rFrom = getRatePerHome(from, home, budget);
  const rTo = getRatePerHome(to, home, budget);

  if (rFrom.isManual || rTo.isManual) {
    if (rFrom.rate > 0 && rTo.rate > 0) {
      return {
        rate: rTo.rate / rFrom.rate,
        isManual: true,
        isLive: false,
        updatedDate: rTo.updatedDate || rFrom.updatedDate || 'Locked'
      };
    }
  }

  const cachedFrom = fxStore.cacheByBase.get(from);
  if (cachedFrom?.rates?.[to]) {
    return {
      rate: Number(cachedFrom.rates[to]),
      isManual: false,
      isLive: true,
      updatedDate: cachedFrom.updatedDate || ''
    };
  }

  if (rFrom.isLive && rTo.isLive && rFrom.rate > 0 && rTo.rate > 0) {
    return {
      rate: rTo.rate / rFrom.rate,
      isManual: false,
      isLive: true,
      updatedDate: rTo.updatedDate || rFrom.updatedDate || ''
    };
  }

  const fFrom = FALLBACK_USD_RATES[from] || 1;
  const fTo = FALLBACK_USD_RATES[to] || 1;
  return { rate: fTo / fFrom, isManual: false, isLive: false, updatedDate: 'Est.' };
}

export function convertToHomeCurrency(amount, itemCurrency, budget = appStore.state?.budget, { applyForeignFee = true } = {}) {
  const num = Number(amount) || 0;
  if (num === 0) return 0;
  const home = String(budget?.homeCurrency || 'USD').toUpperCase();
  const cur = String(itemCurrency || home).toUpperCase();
  if (cur === home) return num;

  const { rate } = getEffectiveExchangeRate(cur, home, budget);
  let converted = num * rate;
  const feePct = Number(budget?.foreignFeePct) || 0;
  if (applyForeignFee && feePct > 0) {
    converted *= 1 + feePct / 100;
  }
  return converted;
}

export function convertHomeToCurrency(homeAmount, targetCurrency, budget = appStore.state?.budget) {
  const target = String(targetCurrency || '').toUpperCase();
  const homeCur = String(budget?.homeCurrency || 'USD').toUpperCase();
  if (!target || target === homeCur) return null;
  const { rate } = getEffectiveExchangeRate(homeCur, target, budget);
  return (Number(homeAmount) || 0) * rate;
}

export function convertHomeToTripCurrency(homeAmount, budget = appStore.state?.budget) {
  const active = getActiveTripCurrencies(budget);
  if (active.length === 0) return null;
  return convertHomeToCurrency(homeAmount, active[0], budget);
}

/**
 * Helper: Format multi-currency conversion summary string (e.g. "≈ ¥138,000 · ≈ €846")
 */
export function formatMultiTripConversions(homeAmount, tripCurrencies, budget, { compact = true, maxShown = 3 } = {}) {
  if (!Array.isArray(tripCurrencies) || tripCurrencies.length === 0) return '';
  const shown = tripCurrencies.slice(0, maxShown).map((code) => {
    const val = convertHomeToCurrency(homeAmount, code, budget);
    return val !== null ? `≈ ${formatMoney(val, code, { compact, budget })}` : '';
  }).filter(Boolean);
  if (tripCurrencies.length > maxShown) {
    shown.push(`+${tripCurrencies.length - maxShown}`);
  }
  return shown.join(' · ');
}

async function fetchJsonSafe(url, timeoutMs = 5500) {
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

export async function refreshExchangeRates(force = false) {
  const budget = appStore.state?.budget;
  const base = String(budget?.homeCurrency || 'USD').toUpperCase();
  const existing = fxStore.cacheByBase.get(base);
  if (!force && existing && Date.now() - (existing.fetchedAt || 0) < FX_CACHE_TTL_MS) {
    return existing;
  }

  if (fxStore.pending.has(base)) return fxStore.pending.get(base);

  const job = (async () => {
    let rates = null;
    let updatedDate = '';
    let source = '';

    // 1. Primary: Frankfurter (free, open-source, zero API key)
    const frank = await fetchJsonSafe(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}`);
    if (frank?.rates && typeof frank.rates === 'object') {
      rates = { [base]: 1, ...frank.rates };
      updatedDate = frank.date || '';
      source = 'Frankfurter';
    }

    // 2. Supplement or Fallback: Open ExchangeRate API (covers 160+ ISO currencies including MMK, MYR, IDR, etc.)
    const openEr = await fetchJsonSafe(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
    if (openEr?.result === 'success' && openEr?.rates) {
      rates = rates ? { ...openEr.rates, ...rates, [base]: 1 } : { [base]: 1, ...openEr.rates };
      if (!updatedDate && openEr.time_last_update_utc) {
        updatedDate = String(openEr.time_last_update_utc).slice(5, 16);
      }
      source = source ? `${source} + Live FX` : 'Open ER';
    }

    if (rates) {
      const entry = { rates, updatedDate, fetchedAt: Date.now(), source };
      fxStore.cacheByBase.set(base, entry);
      saveFxCache();
      plannerHooks.renderBudget();
      return entry;
    }
    return existing || null;
  })();

  fxStore.pending.set(base, job);
  try {
    return await job;
  } finally {
    fxStore.pending.delete(base);
  }
}

/**
 * Multi-Country Auto-Suggest: detects ALL destination currencies not yet enabled on this trip
 */
export function detectSuggestedTripCurrencies(trip = appStore.state) {
  const budget = trip?.budget;
  if (!budget) return [];
  const home = String(budget.homeCurrency || 'USD').toUpperCase();
  const activeSet = new Set(getActiveTripCurrencies(budget));
  const textBlob = (trip?.days || [])
    .map((d) => `${d?.location || ''} ${d?.locationFullName || ''}`)
    .join(' ');

  const found = [];
  const seenCodes = new Set();
  for (const hint of DESTINATION_CURRENCY_HINTS) {
    if (hint.regex.test(textBlob) && hint.code !== home && !activeSet.has(hint.code) && !seenCodes.has(hint.code)) {
      seenCodes.add(hint.code);
      found.push(hint);
    }
  }
  return found;
}

/**
 * ============================================================================
 * BUDGET STATE NORMALIZATION, TRAVELER COUNTS, AUTO EST. SHARE & ANALYTICS
 * ============================================================================
 */
export function inferBudgetCategory(item) {
  if (item?.category) {
    const resolved = resolveCategoryKey(item.category);
    if (resolved && resolved !== 'stop') return resolved;
    if (item.category === 'stop' || item.category === 'other') return 'stop';
  }
  const lbl = String(item?.label || '').toLowerCase();
  if (/hotel|stay|resort|lodg|airbnb|motel|room|night/.test(lbl)) return 'hotel';
  if (/flight|air|plane|baggage|airport/.test(lbl)) return 'flight';
  if (/food|din|meal|lunch|dinner|breakfast|snack|coffee|restaurant/.test(lbl)) return 'food';
  if (/gas|park|fuel|car|drive|uber|lyft|transit|toll|rental/.test(lbl)) return 'drive';
  if (/ticket|activit|zoo|tram|museum|pass|tour|farm|entry|show/.test(lbl)) return 'ticket';
  if (/shop|souvenir|gift|merch|clothes/.test(lbl)) return 'shopping';
  return 'stop';
}

/**
 * Return Existing Budget Expenses Matching a Given Category
 * (Used by Edit Itinerary Stop so users can nest a stop's cost inside an existing Expense's Final Detail Breakdown & Splits)
 */
export function getMatchingBudgetItemsForCategory(categoryKey, budget = appStore.state?.budget) {
  const items = Array.isArray(budget?.items) ? budget.items : [];
  const targetCat = resolveCategoryKey(categoryKey);
  return items.filter(
    (it) =>
      !it.isExcluded &&
      it.sourceType !== 'schedule' &&
      inferBudgetCategory(it) === targetCat
  );
}

/**
 * Find Where a Synced Day Schedule Stop Lives in Budget (Either Standalone Row or Nested Inside an Expense's finalEntries)
 */
export function findBudgetTargetForScheduleEvent(eventId, budget = appStore.state?.budget) {
  const items = Array.isArray(budget?.items) ? budget.items : [];
  if (!eventId) return null;

  const standalone = items.find((it) => it.sourceType === 'schedule' && it.sourceId === eventId);
  if (standalone) {
    return { item: standalone, entry: null };
  }

  for (const item of items) {
    const entries = Array.isArray(item.finalEntries) ? item.finalEntries : [];
    const matchedEntry = entries.find((e) => e.sourceType === 'schedule' && e.sourceId === eventId);
    if (matchedEntry) {
      return { item, entry: matchedEntry };
    }
  }
  return null;
}

function buildDefaultTravelersFromCounts(adults = 2, kids = 0, infants = 0) {
  const list = [];
  const palette = Object.keys(TRAVELER_COLORS);
  let colorIdx = 0;
  const aCount = Math.max(1, Number(adults) || 1);
  const kCount = Math.max(0, Number(kids) || 0);
  const iCount = Math.max(0, Number(infants) || 0);

  for (let i = 1; i <= aCount; i++) {
    list.push({
      id: `trv-a-${i}`,
      name: `Adult ${i}`,
      group: 'adult',
      color: palette[colorIdx++ % palette.length],
      avatar: getDefaultTravelerAvatar('adult', i - 1),
      address: '',
      estShare: null,
      dietary: '',
      gearNeeds: '',
      loyalty: '',
      notes: '',
      docReady: false
    });
  }
  for (let i = 1; i <= kCount; i++) {
    list.push({
      id: `trv-k-${i}`,
      name: `Kid ${i}`,
      group: 'kid',
      color: palette[colorIdx++ % palette.length],
      avatar: getDefaultTravelerAvatar('kid', i - 1),
      address: '',
      estShare: null,
      dietary: '',
      gearNeeds: '',
      loyalty: '',
      notes: '',
      docReady: false
    });
  }
  for (let i = 1; i <= iCount; i++) {
    list.push({
      id: `trv-i-${i}`,
      name: iCount === 1 ? 'Baby' : `Infant ${i}`,
      group: 'infant',
      color: palette[colorIdx++ % palette.length],
      avatar: getDefaultTravelerAvatar('infant', i - 1),
      address: '',
      estShare: null,
      dietary: '',
      gearNeeds: 'Car seat · Stroller',
      loyalty: '',
      notes: '',
      docReady: false
    });
  }
  return list;
}

export function getTravelerCounts(budget = appStore.state?.budget) {
  const travelers = Array.isArray(budget?.travelers) ? budget.travelers : [];
  if (travelers.length === 0) {
    return {
      adults: Number(budget?.adults) || 0,
      kids: Number(budget?.kids) || 0,
      infants: Number(budget?.infants) || 0,
      total: (Number(budget?.adults) || 0) + (Number(budget?.kids) || 0) + (Number(budget?.infants) || 0)
    };
  }
  const adults = travelers.filter((t) => t.group === 'adult').length;
  const kids = travelers.filter((t) => t.group === 'kid').length;
  const infants = travelers.filter((t) => t.group === 'infant').length;
  return { adults, kids, infants, total: travelers.length };
}

export function syncTravelerCountsOnBudget(budget) {
  if (!budget) return;
  const counts = getTravelerCounts(budget);
  budget.adults = counts.adults;
  budget.kids = counts.kids;
  budget.infants = counts.infants;
}

/**
 * Rebalance Adult Est. Shares:
 * Setting a custom Est. Share on one adult automatically makes the other adult(s)
 * calculate the remaining balance (Projected Total - Custom Shares).
 */
export function applyAdultEstShare(budget, travelerId, valueOrNull) {
  if (!budget || !Array.isArray(budget.travelers)) return;
  const target = budget.travelers.find((t) => t.id === travelerId);
  if (!target || target.group !== 'adult') return;

  const parsed = valueOrNull !== null && valueOrNull !== '' && valueOrNull !== undefined && Number.isFinite(Number(valueOrNull))
    ? Math.max(0, Number(valueOrNull))
    : null;

  target.estShare = parsed;

  if (parsed !== null) {
    const otherAdults = budget.travelers.filter((t) => t.group === 'adult' && t.id !== target.id);
    if (otherAdults.length === 1) {
      otherAdults[0].estShare = null;
    } else if (otherAdults.length > 1) {
      const hasAnyAutoOther = otherAdults.some(
        (t) => t.estShare === null || t.estShare === '' || t.estShare === undefined || !Number.isFinite(Number(t.estShare))
      );
      if (!hasAnyAutoOther) {
        otherAdults.forEach((t) => {
          t.estShare = null;
        });
      }
    }
  }
}

export function normalizeBudgetState(rawBudget, baseBudget) {
  const base = baseBudget || {
    homeCurrency: 'USD',
    tripCurrency: '',
    tripCurrencies: [],
    customCurrencies: [],
    manualRate: null,
    manualRates: {},
    foreignFeePct: 0,
    defaultTaxPct: 0,
    defaultTipPct: 0,
    adults: 2,
    kids: 0,
    infants: 0,
    travelers: [],
    items: []
  };

  const customCurrencies = Array.isArray(rawBudget?.customCurrencies)
    ? rawBudget.customCurrencies.map(sanitizeCustomCurrency).filter(Boolean)
    : (Array.isArray(base.customCurrencies) ? base.customCurrencies.map(sanitizeCustomCurrency).filter(Boolean) : []);

  const validCurMap = { ...CURRENCY_META };
  customCurrencies.forEach((c) => { validCurMap[c.code] = c; });

  const rawHome = String(rawBudget?.homeCurrency || base.homeCurrency || 'USD').toUpperCase();
  const homeCurrency = validCurMap[rawHome] ? rawHome : 'USD';

  // Build deduplicated multi-country tripCurrencies[] while preserving backwards compatibility with tripCurrency
  const seenTripCurs = new Set();
  const tripCurrencies = [];
  const pushTripCur = (rawCode) => {
    const c = String(rawCode || '').toUpperCase().trim();
    if (!c || c === homeCurrency || !validCurMap[c] || seenTripCurs.has(c)) return;
    seenTripCurs.add(c);
    tripCurrencies.push(c);
  };
  if (Array.isArray(rawBudget?.tripCurrencies)) {
    rawBudget.tripCurrencies.forEach(pushTripCur);
  }
  if (rawBudget?.tripCurrency) {
    pushTripCur(rawBudget.tripCurrency);
  }
  const tripCurrency = tripCurrencies[0] || '';

  // Per-currency manual rate locks (migrates legacy manualRate to primary tripCurrency)
  const manualRates = {};
  if (rawBudget?.manualRates && typeof rawBudget.manualRates === 'object') {
    Object.entries(rawBudget.manualRates).forEach(([k, v]) => {
      const code = String(k || '').toUpperCase().trim();
      const num = Number(v);
      if (code && code !== homeCurrency && validCurMap[code] && Number.isFinite(num) && num > 0) {
        manualRates[code] = num;
      }
    });
  }
  if (Number(rawBudget?.manualRate) > 0 && tripCurrency && !manualRates[tripCurrency]) {
    manualRates[tripCurrency] = Number(rawBudget.manualRate);
  }
  const manualRate = (tripCurrency && manualRates[tripCurrency]) ? manualRates[tripCurrency] : null;

  const groupCounters = { adult: 0, kid: 0, infant: 0 };
  const rawTravelers = Array.isArray(rawBudget?.travelers) && rawBudget.travelers.length > 0
    ? rawBudget.travelers.map((t, idx) => {
        const group = TRAVELER_GROUPS[t?.group] ? t.group : 'adult';
        const isAdult = group === 'adult';
        const grpIdx = groupCounters[group]++;
        const avatar = (t?.avatar && TRAVELER_AVATARS[t.avatar])
          ? t.avatar
          : getDefaultTravelerAvatar(group, grpIdx);
        return {
          id: t?.id || uid('trv'),
          name: String(t?.name || `Traveler ${idx + 1}`).trim(),
          group,
          color: TRAVELER_COLORS[t?.color] ? t.color : Object.keys(TRAVELER_COLORS)[idx % 6],
          avatar,
          address: String(t?.address || '').trim(),
          estShare: (isAdult && t?.estShare !== null && t?.estShare !== '' && t?.estShare !== undefined && Number.isFinite(Number(t.estShare)))
            ? Math.max(0, Number(t.estShare))
            : null,
          dietary: String(t?.dietary || '').trim(),
          gearNeeds: String(t?.gearNeeds || '').trim(),
          loyalty: String(t?.loyalty || '').trim(),
          notes: String(t?.notes || '').trim(),
          docReady: Boolean(t?.docReady)
        };
      })
    : buildDefaultTravelersFromCounts(
        rawBudget?.adults ?? base.adults ?? 2,
        rawBudget?.kids ?? base.kids ?? 0,
        rawBudget?.infants ?? base.infants ?? 0
      );

  const travelerById = new Map(rawTravelers.map((t) => [t.id, t]));

  const rawItems = Array.isArray(rawBudget?.items) ? rawBudget.items : (base.items || []);
  const items = rawItems.map((it) => {
    const rawItemCur = String(it?.currency || homeCurrency).toUpperCase();
    const itemCurrency = validCurMap[rawItemCur] ? rawItemCur : homeCurrency;

    const finalEntries = Array.isArray(it?.finalEntries)
      ? it.finalEntries.map((e) => {
          const rawECur = String(e?.currency || itemCurrency).toUpperCase();
          const eCur = validCurMap[rawECur] ? rawECur : itemCurrency;
          const rawAssignees = Array.isArray(e?.assigneeIds) ? e.assigneeIds.filter(Boolean) : [];
          let forTravelerId = String(e?.forTravelerId || '').trim();

          // Migrate any legacy kid/infant assignee to forTravelerId so Adults always carry the share cleanly
          const adultAssignees = [];
          rawAssignees.forEach((id) => {
            const trv = travelerById.get(id);
            if (trv && trv.group !== 'adult') {
              if (!forTravelerId) forTravelerId = id;
            } else {
              adultAssignees.push(id);
            }
          });

          const sourceType = e?.sourceType === 'schedule' ? 'schedule' : '';
          return {
            id: e?.id || uid('fe'),
            detail: String(e?.detail || '').trim() || 'Receipt',
            amount: Math.max(0, Number(e?.amount) || 0),
            currency: eCur,
            assigneeIds: adultAssignees,
            forTravelerId,
            paidById: String(e?.paidById || '').trim(),
            sourceType,
            sourceId: sourceType ? String(e?.sourceId || '').trim() : '',
            sourceDayId: sourceType ? String(e?.sourceDayId || '').trim() : '',
            sourceBadge: sourceType ? String(e?.sourceBadge || '').trim() : ''
          };
        })
      : [];

    return {
      ...it,
      id: it?.id || uid('cost'),
      category: inferBudgetCategory(it),
      label: String(it?.label || 'Expense').trim(),
      currency: itemCurrency,
      estimated: Math.max(0, Number(it?.estimated) || 0),
      final: (it?.final !== null && it?.final !== '' && it?.final !== undefined && Number.isFinite(Number(it.final)))
        ? Math.max(0, Number(it.final))
        : null,
      finalEntries,
      note: String(it?.note || '').trim(),
      assigneeIds: Array.isArray(it?.assigneeIds) ? it.assigneeIds.filter(Boolean) : [],
      paidById: String(it?.paidById || '').trim(),
      sourceType: ['booki', 'schedule'].includes(it?.sourceType) ? it.sourceType : 'manual',
      sourceId: it?.sourceId || '',
      sourceDayId: it?.sourceDayId || '',
      sourceBadge: String(it?.sourceBadge || '').trim(),
      isExcluded: Boolean(it?.isExcluded)
    };
  });

  const normalized = {
    homeCurrency,
    tripCurrency,
    tripCurrencies,
    customCurrencies,
    manualRate,
    manualRates,
    foreignFeePct: Math.max(0, Math.min(15, Number(rawBudget?.foreignFeePct) || 0)),
    defaultTaxPct: Math.max(0, Math.min(30, Number(rawBudget?.defaultTaxPct) || 0)),
    defaultTipPct: Math.max(0, Math.min(40, Number(rawBudget?.defaultTipPct) || 0)),
    adults: 0,
    kids: 0,
    infants: 0,
    travelers: rawTravelers,
    items
  };

  syncTravelerCountsOnBudget(normalized);
  return normalized;
}

/**
 * Raw Final Cost in Item's Native Currency
 */
export function getItemFinalCost(item, budget = appStore.state?.budget) {
  if (!item) return null;
  const home = budget?.homeCurrency || 'USD';
  const itemCur = item.currency || home;

  if (Array.isArray(item.finalEntries) && item.finalEntries.length > 0) {
    const allSameCur = item.finalEntries.every((e) => (e.currency || itemCur) === itemCur);
    if (allSameCur) {
      return item.finalEntries.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
    }
    const homeSum = item.finalEntries.reduce(
      (sum, entry) => sum + convertToHomeCurrency(entry.amount, entry.currency || itemCur, budget),
      0
    );
    const { rate } = getEffectiveExchangeRate(home, itemCur, budget);
    return homeSum * rate;
  }

  if (item.final !== null && item.final !== '' && item.final !== undefined && !Number.isNaN(Number(item.final))) {
    return Number(item.final);
  }
  return null;
}

export function getItemHomeTotals(item, budget = appStore.state?.budget) {
  const homeCur = budget?.homeCurrency || 'USD';
  const itemCur = item?.currency || homeCur;
  const estHome = convertToHomeCurrency(Number(item?.estimated) || 0, itemCur, budget);

  let finHome = null;
  if (Array.isArray(item?.finalEntries) && item.finalEntries.length > 0) {
    finHome = item.finalEntries.reduce(
      (sum, entry) => sum + convertToHomeCurrency(entry.amount, entry.currency || itemCur, budget),
      0
    );
  } else if (item?.final !== null && item?.final !== '' && item?.final !== undefined && !Number.isNaN(Number(item.final))) {
    finHome = convertToHomeCurrency(Number(item.final), itemCur, budget);
  }

  return { estHome, finHome, itemCur, homeCur };
}

/**
 * Full Budget Analytics:
 * - Blended Projection (Final + Remaining Estimated)
 * - Adults-Only Per-Person Calculation & Auto-Balancing Remaining Est. Share
 * - Complete Traveler Breakdown (Includes ALL Travelers: Adults' shares + Kids/Infants' Direct spend)
 */
export function getBudgetAnalytics(trip = appStore.state) {
  const budget = trip?.budget || normalizeBudgetState(null, null);
  const homeCur = budget.homeCurrency || 'USD';
  const tripCurrencies = getActiveTripCurrencies(budget);
  const tripCur = tripCurrencies[0] || '';
  const items = Array.isArray(budget.items) ? budget.items : [];
  const activeItems = items.filter((i) => !i.isExcluded);
  const travelers = Array.isArray(budget.travelers) ? budget.travelers : [];
  const allCats = getAllCategories();

  let estTotalHome = 0;
  let finTotalHome = 0;
  let projectedTotalHome = 0;
  let itemsWithFinalCount = 0;
  let syncedBookiCount = 0;
  let syncedScheduleCount = 0;

  const categoryTotals = new Map();

  activeItems.forEach((item) => {
    const { estHome, finHome } = getItemHomeTotals(item, budget);
    estTotalHome += estHome;
    if (finHome !== null) {
      finTotalHome += finHome;
      projectedTotalHome += finHome;
      itemsWithFinalCount++;
    } else {
      projectedTotalHome += estHome;
    }
    if (item.sourceType === 'booki') syncedBookiCount++;
    if (item.sourceType === 'schedule') syncedScheduleCount++;

    const catKey = inferBudgetCategory(item);
    const prev = categoryTotals.get(catKey) || { key: catKey, meta: allCats[catKey] || getCategoryMeta(catKey), estHome: 0, finHome: 0, activeBasis: 0 };
    prev.estHome += estHome;
    if (finHome !== null) prev.finHome += finHome;
    prev.activeBasis += finHome !== null ? finHome : estHome;
    categoryTotals.set(catKey, prev);
  });

  const basisTotal = Array.from(categoryTotals.values()).reduce((s, c) => s + c.activeBasis, 0);
  const categoryBreakdown = Array.from(categoryTotals.values())
    .filter((c) => c.activeBasis > 0)
    .sort((a, b) => b.activeBasis - a.activeBasis)
    .map((c) => ({
      ...c,
      pct: basisTotal > 0 ? Math.max(2, Math.round((c.activeBasis / basisTotal) * 100)) : 0
    }));

  const dayCount = Math.max(1, (trip?.days || []).length);
  const adultTravelers = travelers.filter((t) => t.group === 'adult');
  const payingPool = adultTravelers.length > 0 ? adultTravelers : travelers;
  const payingAdultCount = Math.max(1, adultTravelers.length || Number(budget.adults) || 1);
  const hasBlendedProjection = itemsWithFinalCount > 0 && itemsWithFinalCount < activeItems.length;

  // Blended Final + Remaining Estimated divided by Adults only & Days
  const perDayHome = projectedTotalHome / dayCount;
  const perPersonAvgHome = projectedTotalHome / payingAdultCount;

  // Per-Adult Split & Settle-Up Math (Excludes Kids & Infants from Est. Share)
  const adultMap = new Map();
  payingPool.forEach((t) => {
    const isAdult = t.group === 'adult';
    adultMap.set(t.id, {
      traveler: t,
      directShare: 0,
      sharedPortion: 0,
      calculatedShare: 0,
      customEstShare: (isAdult && t.estShare !== null && t.estShare !== '' && t.estShare !== undefined && Number.isFinite(Number(t.estShare)))
        ? Math.max(0, Number(t.estShare))
        : null,
      autoRemainingShare: null,
      shareSource: 'auto', // 'custom' | 'remaining' | 'auto'
      totalShare: 0,
      totalPaid: 0,
      netBalance: 0,
      entryCount: 0
    });
  });

  const payingIds = payingPool.map((t) => t.id);

  // Track Direct "For" spend across ALL travelers (especially Kids & Infants/Toddlers)
  const spentForByTraveler = new Map();
  travelers.forEach((t) => {
    spentForByTraveler.set(t.id, { traveler: t, totalForHome: 0, count: 0 });
  });

  const allocateCost = (homeAmount, assigneeIds, paidById, forTravelerId = '') => {
    if (homeAmount <= 0) return;

    if (forTravelerId && spentForByTraveler.has(forTravelerId)) {
      const rec = spentForByTraveler.get(forTravelerId);
      rec.totalForHome += homeAmount;
      rec.count += 1;
    }

    if (payingIds.length === 0) return;

    const validAdultAssignees = (Array.isArray(assigneeIds) ? assigneeIds : []).filter((id) => adultMap.has(id));
    const recipients = validAdultAssignees.length > 0 ? validAdultAssignees : payingIds;
    const isDirect = validAdultAssignees.length === 1;
    const perHead = homeAmount / recipients.length;

    recipients.forEach((id) => {
      const rec = adultMap.get(id);
      if (!rec) return;
      if (isDirect) rec.directShare += perHead;
      else rec.sharedPortion += perHead;
      rec.calculatedShare += perHead;
      rec.entryCount += 1;
    });

    if (paidById && adultMap.has(paidById)) {
      adultMap.get(paidById).totalPaid += homeAmount;
    }
  };

  let trackedPaidTotal = 0;

  activeItems.forEach((item) => {
    const itemCur = item.currency || homeCur;
    const entries = Array.isArray(item.finalEntries) ? item.finalEntries : [];

    if (entries.length > 0) {
      entries.forEach((entry) => {
        const homeAmt = convertToHomeCurrency(entry.amount, entry.currency || itemCur, budget);
        const payer = entry.paidById || item.paidById || '';
        const assignees = entry.assigneeIds?.length ? entry.assigneeIds : item.assigneeIds;
        if (payer && adultMap.has(payer)) trackedPaidTotal += homeAmt;
        allocateCost(homeAmt, assignees, payer, entry.forTravelerId || '');
      });
    } else {
      const { estHome, finHome } = getItemHomeTotals(item, budget);
      const amountToSplit = finHome !== null ? finHome : estHome;
      const payer = item.paidById || '';
      if (finHome !== null && payer && adultMap.has(payer)) trackedPaidTotal += finHome;
      allocateCost(amountToSplit, item.assigneeIds, finHome !== null ? payer : '', '');
    }
  });

  // Auto-calculate remaining balance for non-custom adult(s) whenever any adult has a custom Est. Share
  const adultRecords = Array.from(adultMap.values());
  const customAdults = adultRecords.filter((r) => r.customEstShare !== null);
  const autoAdults = adultRecords.filter((r) => r.customEstShare === null);
  const customSharesSumHome = customAdults.reduce((sum, r) => sum + r.customEstShare, 0);
  const remainingPoolHome = Math.max(0, projectedTotalHome - customSharesSumHome);
  const customShareOverByHome = Math.max(0, customSharesSumHome - projectedTotalHome);
  const hasCustomRebalance = customAdults.length > 0 && autoAdults.length > 0;
  const perAutoAdultRemainingHome = hasCustomRebalance ? (remainingPoolHome / autoAdults.length) : 0;

  const travelerSplits = adultRecords.map((r) => {
    let effectiveShare = r.calculatedShare;
    let shareSource = 'auto';
    let autoRemainingShare = null;

    if (r.customEstShare !== null) {
      effectiveShare = r.customEstShare;
      shareSource = 'custom';
    } else if (hasCustomRebalance) {
      effectiveShare = perAutoAdultRemainingHome;
      autoRemainingShare = perAutoAdultRemainingHome;
      shareSource = 'remaining';
    }

    return {
      ...r,
      autoRemainingShare,
      shareSource,
      totalShare: effectiveShare,
      netBalance: r.totalPaid - effectiveShare
    };
  });

  const adultSplitById = new Map(travelerSplits.map((s) => [s.traveler.id, s]));

  // Complete Spend Breakdown covering ALL travelers (Adults + Kids + Infants)
  const allTravelerBreakdowns = travelers.map((t) => {
    const forRec = spentForByTraveler.get(t.id) || { totalForHome: 0, count: 0 };
    const isAdult = t.group === 'adult';
    const adultSplit = adultSplitById.get(t.id) || null;

    if (isAdult && adultSplit) {
      return {
        traveler: t,
        isAdult: true,
        displayAmount: adultSplit.totalShare,
        calculatedShare: adultSplit.calculatedShare,
        directShare: adultSplit.directShare,
        sharedPortion: adultSplit.sharedPortion,
        customEstShare: adultSplit.customEstShare,
        autoRemainingShare: adultSplit.autoRemainingShare,
        shareSource: adultSplit.shareSource,
        totalPaid: adultSplit.totalPaid,
        netBalance: adultSplit.netBalance,
        forTotalHome: forRec.totalForHome,
        forCount: forRec.count
      };
    }

    // Kids & Infants: show Direct spend that Adults used for them (not included in Est. Share or Settle Up)
    return {
      traveler: t,
      isAdult: false,
      displayAmount: forRec.totalForHome,
      calculatedShare: 0,
      directShare: forRec.totalForHome,
      sharedPortion: 0,
      customEstShare: null,
      autoRemainingShare: null,
      shareSource: 'direct-only',
      totalPaid: 0,
      netBalance: 0,
      forTotalHome: forRec.totalForHome,
      forCount: forRec.count
    };
  });

  const taggedForSummary = Array.from(spentForByTraveler.values())
    .filter((x) => x.totalForHome > 0)
    .sort((a, b) => b.totalForHome - a.totalForHome);

  // Greedy Minimal Settle-Up Transfers (Adults only)
  const settlements = [];
  if (trackedPaidTotal > 0.01 && travelerSplits.length > 1) {
    const debtors = travelerSplits
      .filter((t) => t.netBalance < -0.01)
      .map((t) => ({ traveler: t.traveler, amt: Math.abs(t.netBalance) }))
      .sort((a, b) => b.amt - a.amt);
    const creditors = travelerSplits
      .filter((t) => t.netBalance > 0.01)
      .map((t) => ({ traveler: t.traveler, amt: t.netBalance }))
      .sort((a, b) => b.amt - a.amt);

    let di = 0;
    let ci = 0;
    while (di < debtors.length && ci < creditors.length) {
      const payAmt = Math.min(debtors[di].amt, creditors[ci].amt);
      if (payAmt > 0.01) {
        settlements.push({
          from: debtors[di].traveler,
          to: creditors[ci].traveler,
          amount: payAmt
        });
      }
      debtors[di].amt -= payAmt;
      creditors[ci].amt -= payAmt;
      if (debtors[di].amt <= 0.01) di++;
      if (creditors[ci].amt <= 0.01) ci++;
    }
  }

  return {
    homeCur,
    tripCur,
    tripCurrencies,
    estTotalHome,
    finTotalHome,
    projectedTotalHome,
    hasBlendedProjection,
    hasCustomRebalance,
    customSharesSumHome,
    remainingPoolHome,
    customShareOverByHome,
    itemsWithFinalCount,
    syncedBookiCount,
    syncedScheduleCount,
    dayCount,
    travelerCount: travelers.length,
    payingAdultCount,
    perDayHome,
    perPersonAvgHome,
    categoryBreakdown,
    travelerSplits,
    allTravelerBreakdowns,
    taggedForSummary,
    settlements,
    trackedPaidTotal
  };
}

/**
 * ============================================================================
 * TWO-WAY AUTO-SYNC ENGINE: BOOKI & DAY SCHEDULE <-> BUDGET ESTIMATOR
 * Supports both standalone rows AND nesting Schedule stops inside an existing
 * Expense's "Final Detail Breakdown & Splits" (`finalEntries`).
 * ============================================================================
 */
function arraysEqual(a = [], b = []) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function syncBudgetFromSources({ silent = false } = {}) {
  const trip = appStore.state;
  if (!trip || !trip.budget) return false;
  if (!Array.isArray(trip.budget.items)) trip.budget.items = [];

  const homeCur = trip.budget.homeCurrency || 'USD';
  const travelers = Array.isArray(trip.budget.travelers) ? trip.budget.travelers : [];
  const travelerById = new Map(travelers.map((t) => [t.id, t]));

  const existingByKey = new Map();
  trip.budget.items.forEach((it) => {
    if (it.sourceType && it.sourceType !== 'manual' && it.sourceId) {
      existingByKey.set(`${it.sourceType}:${it.sourceId}`, it);
    }
  });

  const activeSourceKeys = new Set();
  const activeNestedTargets = new Map(); // eventId -> targetBudgetItemId
  let changed = false;

  const upsertSyncedRow = ({
    sourceType,
    sourceId,
    sourceDayId = '',
    sourceBadge,
    category,
    label,
    currency,
    estimated,
    finalCost,
    note,
    assigneeIds = [],
    paidById = '',
    isExcluded = false
  }) => {
    const key = `${sourceType}:${sourceId}`;
    activeSourceKeys.add(key);

    const existing = existingByKey.get(key);
    const safeCat = resolveCategoryKey(category);
    const rawCur = String(currency || homeCur).toUpperCase();
    const safeCur = isValidCurrencyCode(rawCur, trip.budget) ? rawCur : homeCur;
    const safeEst = Math.max(0, Number(estimated) || 0);
    const hasFin = finalCost !== null && finalCost !== '' && finalCost !== undefined && Number.isFinite(Number(finalCost)) && Number(finalCost) >= 0;
    const safeFin = hasFin ? Number(finalCost) : null;

    if (existing) {
      const hadEntries = Array.isArray(existing.finalEntries) && existing.finalEntries.length > 0;
      const nextFinal = hadEntries ? getItemFinalCost(existing, trip.budget) : safeFin;

      if (
        existing.category !== safeCat ||
        existing.label !== label ||
        existing.currency !== safeCur ||
        existing.estimated !== safeEst ||
        (!hadEntries && existing.final !== nextFinal) ||
        existing.note !== note ||
        existing.sourceDayId !== sourceDayId ||
        existing.sourceBadge !== sourceBadge ||
        existing.isExcluded !== isExcluded
      ) {
        existing.category = safeCat;
        existing.label = label;
        existing.currency = safeCur;
        existing.estimated = safeEst;
        if (!hadEntries) existing.final = nextFinal;
        existing.note = note;
        existing.sourceDayId = sourceDayId;
        existing.sourceBadge = sourceBadge;
        existing.isExcluded = isExcluded;
        if (assigneeIds.length && !existing.assigneeIds?.length) existing.assigneeIds = [...assigneeIds];
        if (paidById && !existing.paidById) existing.paidById = paidById;
        changed = true;
      }
    } else {
      trip.budget.items.push({
        id: uid('cost'),
        category: safeCat,
        label,
        currency: safeCur,
        estimated: safeEst,
        final: safeFin,
        finalEntries: [],
        note,
        assigneeIds: [...assigneeIds],
        paidById,
        sourceType,
        sourceId,
        sourceDayId,
        sourceBadge,
        isExcluded
      });
      changed = true;
    }
  };

  // 1. Sync Booki Bookings
  (trip.reservations || []).forEach((res) => {
    const hasCost = (Number(res?.estimatedCost) > 0) || (res?.finalCost !== null && res?.finalCost !== '' && res?.finalCost !== undefined && Number(res?.finalCost) >= 0);
    if (!res?.syncToBudget || !hasCost) return;

    const statusTag = res.status === 'cancelled'
      ? 'Booki · Cancelled'
      : res.status === 'confirmed'
        ? 'Booki · Confirmed'
        : 'Booki';

    upsertSyncedRow({
      sourceType: 'booki',
      sourceId: res.id,
      sourceBadge: statusTag,
      category: res.type || 'hotel',
      label: res.title || 'Booking',
      currency: res.costCurrency || homeCur,
      estimated: Number(res.estimatedCost) || 0,
      finalCost: res.finalCost,
      note: [res.provider, res.checkIn].filter(Boolean).join(' · '),
      assigneeIds: Array.isArray(res.assigneeIds) ? res.assigneeIds : [],
      paidById: res.paidById || '',
      isExcluded: res.status === 'cancelled'
    });
  });

  // 2. Sync Day Schedule Stops (Either Nested Inside an Existing Expense's Final Detail Breakdown OR Standalone Row)
  (trip.days || []).forEach((day, dIdx) => {
    const dayTag = `Day ${dIdx + 1}`;
    const dayBadge = `${dayTag} · ${day.shortDay || ''}`.replace(/ · $/, '');

    (day.events || []).forEach((ev) => {
      const hasFinal = ev?.finalCost !== null && ev?.finalCost !== '' && ev?.finalCost !== undefined && Number.isFinite(Number(ev?.finalCost)) && Number(ev?.finalCost) >= 0;
      const hasEst = Number(ev?.estimatedCost) > 0;
      if (!ev?.syncToBudget || (!hasFinal && !hasEst)) return;

      const shortTitle = String(ev.text || 'Itinerary Stop').trim();
      const label = shortTitle.length > 52 ? `${shortTitle.slice(0, 50).trim()}…` : shortTitle;
      const rawCur = String(ev.costCurrency || homeCur).toUpperCase();
      const safeCur = isValidCurrencyCode(rawCur, trip.budget) ? rawCur : homeCur;

      // Sanitize traveler split fields (keep only Adult IDs in assigneeIds, Kids/Infants in forTravelerId)
      const rawAssignees = Array.isArray(ev.assigneeIds) ? ev.assigneeIds.filter(Boolean) : [];
      let forTravelerId = String(ev.forTravelerId || '').trim();
      const adultAssignees = [];
      rawAssignees.forEach((id) => {
        const trv = travelerById.get(id);
        if (trv && trv.group !== 'adult') {
          if (!forTravelerId) forTravelerId = id;
        } else {
          adultAssignees.push(id);
        }
      });
      const paidById = String(ev.paidById || '').trim();

      // Check if user chose an existing Expense's "Final Detail Breakdown & Splits"
      const requestedTargetId = String(ev.budgetTargetItemId || '').trim();
      const targetItem = requestedTargetId
        ? trip.budget.items.find((it) => it.id === requestedTargetId && it.sourceType !== 'schedule' && !it.isExcluded)
        : null;

      if (targetItem) {
        if (!Array.isArray(targetItem.finalEntries)) targetItem.finalEntries = [];

        // Preserve any pre-existing manual single Final amount before adding the first breakdown entry
        if (
          targetItem.finalEntries.length === 0 &&
          targetItem.final !== null &&
          targetItem.final !== '' &&
          Number(targetItem.final) > 0
        ) {
          targetItem.finalEntries.push({
            id: uid('fe'),
            detail: 'Previous Final Entry',
            amount: Number(targetItem.final),
            currency: targetItem.currency || homeCur,
            assigneeIds: [],
            forTravelerId: '',
            paidById: '',
            sourceType: '',
            sourceId: '',
            sourceDayId: '',
            sourceBadge: ''
          });
          changed = true;
        }

        const nestedAmount = hasFinal ? Number(ev.finalCost) : Math.max(0, Number(ev.estimatedCost) || 0);
        const existingEntry = targetItem.finalEntries.find(
          (e) => e.sourceType === 'schedule' && e.sourceId === ev.id
        );

        if (existingEntry) {
          if (
            existingEntry.detail !== label ||
            existingEntry.amount !== nestedAmount ||
            existingEntry.currency !== safeCur ||
            !arraysEqual(existingEntry.assigneeIds || [], adultAssignees) ||
            (existingEntry.forTravelerId || '') !== forTravelerId ||
            (existingEntry.paidById || '') !== paidById ||
            (existingEntry.sourceDayId || '') !== day.id ||
            (existingEntry.sourceBadge || '') !== dayBadge
          ) {
            existingEntry.detail = label;
            existingEntry.amount = nestedAmount;
            existingEntry.currency = safeCur;
            existingEntry.assigneeIds = [...adultAssignees];
            existingEntry.forTravelerId = forTravelerId;
            existingEntry.paidById = paidById;
            existingEntry.sourceDayId = day.id;
            existingEntry.sourceBadge = dayBadge;
            changed = true;
          }
        } else {
          targetItem.finalEntries.push({
            id: uid('fe'),
            detail: label,
            amount: nestedAmount,
            currency: safeCur,
            assigneeIds: [...adultAssignees],
            forTravelerId,
            paidById,
            sourceType: 'schedule',
            sourceId: ev.id,
            sourceDayId: day.id,
            sourceBadge: dayBadge
          });
          changed = true;
        }

        const recalculatedFinal = getItemFinalCost(targetItem, trip.budget);
        if (targetItem.final !== recalculatedFinal) {
          targetItem.final = recalculatedFinal;
          changed = true;
        }

        activeNestedTargets.set(ev.id, targetItem.id);
        return;
      }

      // If target expense was deleted, reset target pointer and fall back to standalone row
      if (requestedTargetId && !targetItem) {
        ev.budgetTargetItemId = '';
      }

      upsertSyncedRow({
        sourceType: 'schedule',
        sourceId: ev.id,
        sourceDayId: day.id,
        sourceBadge: dayBadge,
        category: ev.category || 'stop',
        label,
        currency: safeCur,
        estimated: Number(ev.estimatedCost) || 0,
        finalCost: ev.finalCost,
        note: [ev.time, ev.location].filter(Boolean).join(' · '),
        assigneeIds: adultAssignees,
        paidById,
        isExcluded: false
      });
    });
  });

  // 3. Remove orphaned nested schedule entries from any Expense's finalEntries
  trip.budget.items.forEach((item) => {
    if (!Array.isArray(item.finalEntries) || item.finalEntries.length === 0) return;
    const before = item.finalEntries.length;
    item.finalEntries = item.finalEntries.filter((entry) => {
      if (entry.sourceType !== 'schedule' || !entry.sourceId) return true;
      return activeNestedTargets.get(entry.sourceId) === item.id;
    });
    if (item.finalEntries.length !== before) {
      item.final = item.finalEntries.length > 0 ? getItemFinalCost(item, trip.budget) : null;
      changed = true;
    }
  });

  // 4. Remove orphaned standalone synced items
  const beforeLen = trip.budget.items.length;
  trip.budget.items = trip.budget.items.filter((it) => {
    if (!it.sourceType || it.sourceType === 'manual') return true;
    return activeSourceKeys.has(`${it.sourceType}:${it.sourceId}`);
  });
  if (trip.budget.items.length !== beforeLen) changed = true;

  if (changed && !silent) {
    plannerHooks.renderBudget();
  }
  return changed;
}

/**
 * Unlink a Day Schedule Stop When Its Synced Entry Is Deleted From an Expense's Final Detail Breakdown
 */
export function unlinkScheduleNestedEntry(sourceId) {
  if (!sourceId) return false;
  const days = appStore.state?.days || [];
  for (const day of days) {
    const ev = (day.events || []).find((e) => e.id === sourceId);
    if (ev) {
      ev.syncToBudget = false;
      ev.budgetTargetItemId = '';
      plannerHooks.renderItinerary();
      return true;
    }
  }
  return false;
}

export function syncBudgetRowBackToSource(row) {
  if (!row || !row.sourceId) return;
  const state = appStore.state;

  if (row.sourceType === 'booki') {
    const res = (state.reservations || []).find((r) => r.id === row.sourceId);
    if (res) {
      res.estimatedCost = row.estimated;
      res.finalCost = row.final;
      res.costCurrency = row.currency;
      res.type = row.category;
      plannerHooks.renderReservations();
    }
  } else if (row.sourceType === 'schedule') {
    for (const day of (state.days || [])) {
      const ev = (day.events || []).find((e) => e.id === row.sourceId);
      if (ev) {
        ev.estimatedCost = row.estimated;
        ev.finalCost = row.final;
        ev.costCurrency = row.currency;
        ev.category = row.category;
        plannerHooks.renderItinerary();
        break;
      }
    }
  }
}