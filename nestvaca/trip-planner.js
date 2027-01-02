import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, doc, getDoc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  normalizeTripSchedules,
  computeTripTravelLegs
} from './trip-timeline-engine.js';

/**
 * Crisp Inline SVG Icon Library (Shared Across Dashboard, Timeline, Booki, Budget, Checklist, Security & Mapify)
 */
export const ICONS = {
  booki: `<svg viewBox="0 0 32 32" fill="none" class="w-6 h-6">
    <defs>
      <linearGradient id="bookiBodyGrad" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fb923c" />
        <stop offset="52%" stop-color="#f472b6" />
        <stop offset="100%" stop-color="#38bdf8" />
      </linearGradient>
    </defs>
    <!-- Cute Bookmark Ribbon -->
    <path d="M19.5 3.5h5v6.5l-2.5-1.8-2.5 1.8V3.5Z" fill="#fde047" stroke="#fef08a" stroke-width="0.8" stroke-linejoin="round"/>
    <!-- Rounded Notebook / Pass Body -->
    <rect x="5" y="6" width="22" height="22" rx="6.5" fill="url(#bookiBodyGrad)" stroke="rgba(255,255,255,0.55)" stroke-width="1.2"/>
    <!-- Soft Glass Shine -->
    <path d="M9.5 8.5h7" stroke="rgba(255,255,255,0.55)" stroke-width="1.4" stroke-linecap="round"/>
    <!-- Cute Smiling Face -->
    <circle cx="12.2" cy="16.4" r="1.45" fill="#0f172a"/>
    <circle cx="19.8" cy="16.4" r="1.45" fill="#0f172a"/>
    <circle cx="12.7" cy="15.9" r="0.45" fill="#ffffff"/>
    <circle cx="20.3" cy="15.9" r="0.45" fill="#ffffff"/>
    <!-- Rosy Cheeks -->
    <ellipse cx="9.8" cy="18.6" rx="1.5" ry="0.9" fill="rgba(255,228,230,0.65)"/>
    <ellipse cx="22.2" cy="18.6" rx="1.5" ry="0.9" fill="rgba(255,228,230,0.65)"/>
    <!-- Happy Smile -->
    <path d="M13.6 19.6c1.2 1.5 3.6 1.5 4.8 0" stroke="#0f172a" stroke-width="1.5" stroke-linecap="round"/>
    <!-- Little Sparkle -->
    <path d="M26.5 22.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z" fill="#fef08a"/>
  </svg>`,
  checklistMascot: `<svg viewBox="0 0 32 32" fill="none" class="w-6 h-6">
    <defs>
      <linearGradient id="chkMascotGrad" x1="4" y1="6" x2="28" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#34d399" />
        <stop offset="52%" stop-color="#38bdf8" />
        <stop offset="100%" stop-color="#fb923c" />
      </linearGradient>
    </defs>
    <!-- Cute Suitcase Handle -->
    <path d="M12 7.5V5.6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1.9" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round"/>
    <!-- Rounded Carry-On Body -->
    <rect x="4.5" y="7.5" width="23" height="20" rx="6.5" fill="url(#chkMascotGrad)" stroke="rgba(255,255,255,0.58)" stroke-width="1.2"/>
    <!-- Soft Glass Shine -->
    <path d="M9 10.2h7.5" stroke="rgba(255,255,255,0.58)" stroke-width="1.4" stroke-linecap="round"/>
    <!-- Cute Smiling Face -->
    <circle cx="12" cy="17.2" r="1.45" fill="#0f172a"/>
    <circle cx="20" cy="17.2" r="1.45" fill="#0f172a"/>
    <circle cx="12.5" cy="16.7" r="0.45" fill="#ffffff"/>
    <circle cx="20.5" cy="16.7" r="0.45" fill="#ffffff"/>
    <!-- Rosy Cheeks -->
    <ellipse cx="9.6" cy="19.4" rx="1.5" ry="0.9" fill="rgba(255,228,230,0.68)"/>
    <ellipse cx="22.4" cy="19.4" rx="1.5" ry="0.9" fill="rgba(255,228,230,0.68)"/>
    <!-- Happy Smile -->
    <path d="M13.6 20.4c1.2 1.45 3.6 1.45 4.8 0" stroke="#0f172a" stroke-width="1.5" stroke-linecap="round"/>
    <!-- Mini Checkmark Badge -->
    <circle cx="25.5" cy="9.5" r="4.2" fill="#fde047" stroke="#0f172a" stroke-width="1"/>
    <path d="M23.7 9.5l1.2 1.2 2.4-2.4" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
  highlighter: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>`,
  listBullet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>`,
  listNumber: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><line x1="10" y1="6" x2="21" y2="6"/><line x1="10" y1="12" x2="21" y2="12"/><line x1="10" y1="18" x2="21" y2="18"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/></svg>`,
  checklist: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><rect x="3" y="5" width="6" height="6" rx="1.2"/><path d="m4.5 8 1.2 1.2 2-2.2"/><line x1="12" y1="8" x2="21" y2="8"/><rect x="3" y="14" width="6" height="6" rx="1.2"/><line x1="12" y1="17" x2="21" y2="17"/></svg>`,
  clearFormat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M4 7V4h16v3"/><path d="M5 20h6"/><path d="M13 4 8 20"/><path d="m15 15 5 5"/><path d="m20 15-5 5"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
  chevronLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><polyline points="15 18 9 12 15 6"/></svg>`,
  chevronRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><polyline points="9 18 15 12 9 6"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><polyline points="18 15 12 9 6 15"/></svg>`,
  arrowDown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><polyline points="6 9 12 15 18 9"/></svg>`,
  info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><polyline points="20 6 9 17 4 12"/></svg>`,
  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  hash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  cloud: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
  rain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v2"/><path d="M12 19v2"/><path d="M16 19v2"/></svg>`,
  drive: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M14 16H9m10 0h3v-3.15a1 1 0 0 0-.84-.99L16 11l-2.7-3.6a1 1 0 0 0-.8-.4H5.24a2 2 0 0 0-1.8 1.1l-.8 1.63A6 6 0 0 0 2 12.42V16h2"/><circle cx="6.5" cy="16.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></svg>`,
  hotel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/></svg>`,
  food: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`,
  highlight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`,
  explore: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  stop: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  ticket: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>`,
  mountain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>`,
  leaf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`,
  plane: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>`,
  globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
  newTrip: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="9.5" y1="13.5" x2="14.5" y2="13.5"/></svg>`,
  trips: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  bag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
  wallet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>`,
  chevronDown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><polyline points="6 9 12 15 18 9"/></svg>`,
  receipt: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>`,
  grip: `<svg viewBox="0 0 24 24" fill="currentColor" class="w-4 h-4"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  unlock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>`,
  copyToDay: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M10 15h5"/><path d="m13 13 2 2-2 2"/></svg>`,
  route: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>`,
  walk: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><circle cx="13" cy="4" r="2"/><path d="m13.5 8.5-2.5 5 3.5 3 1 5.5"/><path d="m11 13.5-3 3-2 4.5"/><path d="m10 9.5 4.5-1 2.5 3"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  calendarClock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h5"/><circle cx="16" cy="16" r="6"/><path d="M16 14v2.2l1.6 1"/></svg>`,
  palette: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
  wand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M15 4V2"/><path d="M15 16v-2"/><path d="M8 9h2"/><path d="M20 9h2"/><path d="M17.8 11.8 19 13"/><path d="M15 9h.01"/><path d="M17.8 6.2 19 5"/><path d="m3 21 9-9"/><path d="M12.2 6.2 11 5"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  coffee: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>`,
  music: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  umbrella: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M22 12a10.06 10.06 1 0 0-20 0Z"/><path d="M12 12v8a2 2 0 0 0 4 0"/><path d="M12 2v1"/></svg>`,
  gift: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>`,

  // Budget Command Center, Travelers, FX & Sync Icons
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  userPlus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="17" y1="11" x2="23" y2="11"/></svg>`,
  currency: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><circle cx="12" cy="12" r="9"/><path d="M14.8 9A2 2 0 0 0 13 8h-2a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-2a2 2 0 0 1-1.8-1"/><path d="M12 6v2"/><path d="M12 16v2"/></svg>`,
  arrowLeftRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>`,
  calculator: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="18"/><path d="M8 10h.01"/><path d="M12 10h.01"/><path d="M16 10h.01"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/></svg>`,
  shieldCheck: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
  syncLink: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,

  // Trip Readiness Hub Packing Icons
  suitcase: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><rect x="4" y="7" width="16" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M9 7v13"/><path d="M15 7v13"/></svg>`,
  baby: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><circle cx="12" cy="13" r="8"/><path d="M9 12h.01"/><path d="M15 12h.01"/><path d="M10 16c.8.8 3.2.8 4 0"/><path d="M12 5c0-1.5 1.2-2.2 2-1.6"/></svg>`,
  snowflake: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><path d="m19 5-14 14"/><path d="m5 5 14 14"/></svg>`,
  medkit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="9.5" y1="13.5" x2="14.5" y2="13.5"/></svg>`,
  sparkles: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><path d="m12 3-1.6 4.6L5.8 9.2l4.6 1.6L12 15.4l1.6-4.6 4.6-1.6-4.6-1.6L12 3Z"/><path d="M5 17l.8 2.2L8 20l-2.2.8L5 23l-.8-2.2L2 20l2.2-.8L5 17Z"/><path d="M19 14l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6Z"/></svg>`,
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7"/><path d="M14 17.5h7"/></svg>`
};

/**
 * ============================================================================
 * TRIP LIFECYCLE STAGES (8 Animated Stages for My Trips & Dashboard Hero)
 * ============================================================================
 */
export const TRIP_STAGE_ORDER = [
  'active',
  'planning',
  'upcoming',
  'booked',
  'on_hold',
  'completed',
  'cancelled',
  'wishlist'
];

export const TRIP_STAGE_META = {
  active: {
    key: 'active',
    label: 'Active',
    desc: 'Live trip in progress',
    badgeClass: 'trip-stage--active',
    useDot: true,
    iconSvg: ''
  },
  planning: {
    key: 'planning',
    label: 'Planning',
    desc: 'Building itinerary & stops',
    badgeClass: 'trip-stage--planning',
    useDot: false,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-3 h-3"><path d="m12 3-1.6 4.6L5.8 9.2l4.6 1.6L12 15.4l1.6-4.6 4.6-1.6-4.6-1.6L12 3Z"/></svg>`
  },
  upcoming: {
    key: 'upcoming',
    label: 'Upcoming',
    desc: 'Countdown to takeoff',
    badgeClass: 'trip-stage--upcoming',
    useDot: false,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-3 h-3"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>`
  },
  booked: {
    key: 'booked',
    label: 'Booked',
    desc: 'Stays & tickets confirmed',
    badgeClass: 'trip-stage--booked',
    useDot: false,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="w-3 h-3"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`
  },
  on_hold: {
    key: 'on_hold',
    label: 'On Hold',
    desc: 'Paused for now',
    badgeClass: 'trip-stage--on_hold',
    useDot: false,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="w-3 h-3"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`
  },
  completed: {
    key: 'completed',
    label: 'Completed',
    desc: 'Finished & memories saved',
    badgeClass: 'trip-stage--completed',
    useDot: false,
    iconSvg: `<svg viewBox="0 0 24 24" fill="currentColor" class="w-3 h-3"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
  },
  cancelled: {
    key: 'cancelled',
    label: 'Cancelled',
    desc: 'Trip called off',
    badgeClass: 'trip-stage--cancelled',
    useDot: false,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="w-3 h-3"><circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`
  },
  wishlist: {
    key: 'wishlist',
    label: 'Wishlist',
    desc: 'Dream destination idea',
    badgeClass: 'trip-stage--wishlist',
    useDot: false,
    iconSvg: `<svg viewBox="0 0 24 24" fill="currentColor" class="w-3 h-3"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`
  }
};

export function normalizeTripStage(rawStage) {
  const key = String(rawStage || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (TRIP_STAGE_META[key]) return key;
  if (key === 'complete' || key === 'done' || key === 'finished') return 'completed';
  if (key === 'cancel' || key === 'canceled') return 'cancelled';
  if (key === 'hold' || key === 'paused') return 'on_hold';
  if (key === 'dream' || key === 'idea') return 'wishlist';
  return 'active';
}

export function getTripStageMeta(stageKey) {
  return TRIP_STAGE_META[normalizeTripStage(stageKey)] || TRIP_STAGE_META.active;
}

export function renderTripStageBadgeHtml(
  stageKey,
  { size = 'sm', showChevron = false, extraClass = '' } = {}
) {
  const meta = getTripStageMeta(stageKey);
  const sizeCls = size === 'md' ? 'trip-stage-badge--md' : 'trip-stage-badge--sm';
  const leadHtml = meta.useDot
    ? `<span class="trip-stage-dot shrink-0"></span>`
    : `<span class="trip-stage-icon">${meta.iconSvg}</span>`;
  const chevHtml = showChevron
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" class="w-2.5 h-2.5 opacity-80 ml-0.5 shrink-0"><polyline points="6 9 12 15 18 9"/></svg>`
    : '';

  return `<span class="trip-stage-badge ${sizeCls} ${meta.badgeClass} ${extraClass}">${leadHtml}<span>${esc(meta.label)}</span>${chevHtml}</span>`;
}

/**
 * ============================================================================
 * UNIFIED SHARED CATEGORY SYSTEM (Day Schedule · Booki · Budget Estimator · Mapify)
 * ============================================================================
 */
export const UNIFIED_CATEGORIES = {
  hotel: {
    id: 'hotel',
    label: 'Hotels & Stays',
    shortLabel: 'Hotels',
    defaultName: 'Hotels & Lodging',
    placeholder: 'e.g. Riverside Hotel, Palm Desert Resort',
    icon: 'hotel',
    color: 'bg-indigo-500/15 border-indigo-400/35 text-indigo-300',
    style: 'bg-gradient-to-br from-indigo-500/25 to-blue-500/20 border-indigo-400/40 text-indigo-300 shadow-indigo-500/15',
    accent: 'bg-gradient-to-r from-indigo-400 via-sky-400 to-transparent',
    ambient: 'bg-gradient-to-r from-indigo-400/80 via-violet-300/60 to-transparent',
    anim: 'cat-anim-float',
    rgb: [129, 140, 248],
    hex: '#818cf8',
    titlePlaceholder: 'e.g. The Mission Inn Hotel & Spa · Palm Desert Airbnb',
    providerPlaceholder: 'e.g. Booking.com · Marriott · Airbnb Host',
    locationPlaceholder: 'e.g. 3649 Mission Inn Ave, Riverside, CA',
    startLabel: 'Check-In',
    endLabel: 'Check-Out',
    linkLabelPlaceholder: 'e.g. Marriott, Airbnb',
    codePlaceholder: 'e.g. HTL-849201',
    notePlaceholder: 'e.g. Early check-in requested, door code #4821, parking pass...'
  },
  flight: {
    id: 'flight',
    label: 'Flights & Airfare',
    shortLabel: 'Flights',
    defaultName: 'Flights & Airfare',
    placeholder: 'e.g. Round-trip tickets, Checked bags',
    icon: 'plane',
    color: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
    style: 'bg-gradient-to-br from-sky-500/25 to-cyan-500/20 border-sky-400/40 text-sky-300 shadow-sky-500/15',
    accent: 'bg-gradient-to-r from-sky-400 via-cyan-300 to-transparent',
    ambient: 'bg-gradient-to-r from-sky-400/80 via-cyan-300/60 to-transparent',
    anim: 'cat-anim-glide',
    rgb: [56, 189, 248],
    hex: '#38bdf8',
    titlePlaceholder: 'e.g. LAX → PSP · Delta DL 1422',
    providerPlaceholder: 'e.g. Delta Air Lines · Terminal 3 · Seats 12A/12B',
    locationPlaceholder: 'e.g. Los Angeles (LAX) → Palm Springs (PSP)',
    startLabel: 'Departure',
    endLabel: 'Arrival',
    linkLabelPlaceholder: 'e.g. Delta Check-In',
    codePlaceholder: 'e.g. PNR-X7K9M2',
    notePlaceholder: 'e.g. Boarding Group 2, 1 carry-on + stroller gate check...'
  },
  drive: {
    id: 'drive',
    label: 'Drive / Rental / Transit',
    shortLabel: 'Transit',
    defaultName: 'Gas / Parking / Rental',
    placeholder: 'e.g. Fuel refill, Enterprise SUV, Mission Inn Parking',
    icon: 'drive',
    color: 'bg-teal-500/15 border-teal-400/35 text-teal-300',
    style: 'bg-gradient-to-br from-emerald-500/25 to-teal-500/20 border-emerald-400/40 text-emerald-300 shadow-emerald-500/15',
    accent: 'bg-gradient-to-r from-emerald-400 via-teal-300 to-transparent',
    ambient: 'bg-gradient-to-r from-teal-400/80 via-sky-300/60 to-transparent',
    anim: 'cat-anim-glide',
    rgb: [45, 212, 191],
    hex: '#2dd4bf',
    titlePlaceholder: 'e.g. Midsize SUV · Enterprise · Airport Parking',
    providerPlaceholder: 'e.g. Enterprise · Hertz · Turo · Train Pass',
    locationPlaceholder: 'e.g. PSP Airport Rental Center',
    startLabel: 'Pick-Up / Depart',
    endLabel: 'Drop-Off / Arrive',
    linkLabelPlaceholder: 'e.g. Enterprise, Turo',
    codePlaceholder: 'e.g. CAR-559012',
    notePlaceholder: 'e.g. Full-to-full fuel policy, car seat requested, Skip the Counter...'
  },
  food: {
    id: 'food',
    label: 'Food & Dining',
    shortLabel: 'Dining',
    defaultName: 'Food & Dining',
    placeholder: "e.g. Peaks Dinner, Sherman's Deli, Coffee",
    icon: 'food',
    color: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
    style: 'bg-gradient-to-br from-amber-500/25 to-orange-500/20 border-amber-400/40 text-amber-300 shadow-amber-500/15',
    accent: 'bg-gradient-to-r from-amber-400 via-orange-400 to-transparent',
    ambient: 'bg-gradient-to-r from-amber-400/85 via-orange-300/60 to-transparent',
    anim: 'cat-anim-steam',
    rgb: [251, 191, 36],
    hex: '#fbbf24',
    titlePlaceholder: 'e.g. Peaks Restaurant · Sunset Dinner',
    providerPlaceholder: 'e.g. OpenTable · Party of 3 (2 Adults, 1 Infant)',
    locationPlaceholder: 'e.g. Mountain Station, Palm Springs, CA',
    startLabel: 'Reservation',
    endLabel: 'End Time',
    linkLabelPlaceholder: 'e.g. Peaks Dining, Menu',
    codePlaceholder: 'e.g. OT-39284',
    notePlaceholder: 'e.g. Window table requested, high chair needed, 15-min grace period...'
  },
  ticket: {
    id: 'ticket',
    label: 'Tickets & Attractions',
    shortLabel: 'Tickets',
    defaultName: 'Tickets & Attractions',
    placeholder: 'e.g. WildLights Bundle, Aerial Tramway, Museum',
    icon: 'ticket',
    color: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
    style: 'bg-gradient-to-br from-rose-500/25 to-fuchsia-500/20 border-rose-400/40 text-rose-300 shadow-rose-500/15',
    accent: 'bg-gradient-to-r from-rose-400 via-fuchsia-400 to-transparent',
    ambient: 'bg-gradient-to-r from-rose-400/85 via-fuchsia-300/60 to-transparent',
    anim: 'cat-anim-sparkle',
    rgb: [251, 113, 133],
    hex: '#fb7185',
    titlePlaceholder: 'e.g. WildLights Day + Night Bundle · Tramway',
    providerPlaceholder: 'e.g. Official Site · 2 Adults, 1 Infant (Free)',
    locationPlaceholder: 'e.g. The Living Desert Zoo, Palm Desert, CA',
    startLabel: 'Start / Entry',
    endLabel: 'End / Exit',
    linkLabelPlaceholder: 'e.g. Tram, 123 Farm',
    codePlaceholder: 'e.g. TKT-904821',
    notePlaceholder: 'e.g. Mobile QR code saved in Apple Wallet, arrive 15 mins early...'
  },
  highlight: {
    id: 'highlight',
    label: 'Highlight Event',
    shortLabel: 'Highlights',
    defaultName: 'Highlight Events',
    placeholder: 'e.g. Festival of Lights, Concert, Special Show',
    icon: 'highlight',
    color: 'bg-orange-500/15 border-orange-400/35 text-orange-300',
    style: 'bg-gradient-to-br from-orange-500/25 to-rose-500/20 border-orange-400/40 text-orange-300 shadow-orange-500/15',
    accent: 'bg-gradient-to-r from-orange-400 via-rose-400 to-transparent',
    ambient: 'bg-gradient-to-r from-orange-400/90 via-rose-400/60 to-transparent',
    anim: 'cat-anim-sparkle',
    rgb: [251, 146, 60],
    hex: '#fb923c',
    titlePlaceholder: 'e.g. Mission Inn Festival of Lights · VIP Show',
    providerPlaceholder: 'e.g. Event Organizer · Front Row',
    locationPlaceholder: 'e.g. Downtown Event Plaza',
    startLabel: 'Event Start',
    endLabel: 'Event End',
    linkLabelPlaceholder: 'e.g. Event Pass',
    codePlaceholder: 'e.g. EVT-77412',
    notePlaceholder: 'e.g. Arrive 20 minutes early for best views...'
  },
  explore: {
    id: 'explore',
    label: 'Explore & Sightseeing',
    shortLabel: 'Explore',
    defaultName: 'Explore & Sightseeing',
    placeholder: 'e.g. Botanical Garden, Guided Tour, Park Pass',
    icon: 'explore',
    color: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
    style: 'bg-gradient-to-br from-emerald-500/25 to-green-500/20 border-emerald-400/40 text-emerald-300 shadow-emerald-500/15',
    accent: 'bg-gradient-to-r from-emerald-400 via-lime-300 to-transparent',
    ambient: 'bg-gradient-to-r from-emerald-400/85 via-teal-300/60 to-transparent',
    anim: 'cat-anim-compass',
    rgb: [52, 211, 153],
    hex: '#34d399',
    titlePlaceholder: 'e.g. Moorten Botanical Garden · Guided Walk',
    providerPlaceholder: 'e.g. National Park Pass · Local Guide',
    locationPlaceholder: 'e.g. Visitor Center or Trailhead',
    startLabel: 'Start Time',
    endLabel: 'End Time',
    linkLabelPlaceholder: 'e.g. Park Info',
    codePlaceholder: 'e.g. EXP-20419',
    notePlaceholder: 'e.g. Bring water, camera, and comfortable shoes...'
  },
  shopping: {
    id: 'shopping',
    label: 'Shopping & Souvenirs',
    shortLabel: 'Shopping',
    defaultName: 'Shopping & Souvenirs',
    placeholder: 'e.g. Gift shop, Holiday ornaments, Local market',
    icon: 'bag',
    color: 'bg-pink-500/15 border-pink-400/35 text-pink-300',
    style: 'bg-gradient-to-br from-pink-500/25 to-rose-500/20 border-pink-400/40 text-pink-300 shadow-pink-500/15',
    accent: 'bg-gradient-to-r from-pink-400 via-rose-300 to-transparent',
    ambient: 'bg-gradient-to-r from-pink-400/85 via-rose-300/60 to-transparent',
    anim: 'cat-anim-bounce',
    rgb: [244, 114, 182],
    hex: '#f472b6',
    titlePlaceholder: 'e.g. Desert Hills Outlets · Artisan Market',
    providerPlaceholder: 'e.g. Store / Mall Directory',
    locationPlaceholder: 'e.g. Downtown Shops',
    startLabel: 'Visit Time',
    endLabel: 'End Time',
    linkLabelPlaceholder: 'e.g. Store Map',
    codePlaceholder: 'e.g. ORD-51209',
    notePlaceholder: 'e.g. Souvenirs, gifts, or tax-free shopping receipt...'
  },
  stop: {
    id: 'stop',
    label: 'Essentials & General',
    shortLabel: 'General',
    defaultName: 'Essentials & Misc',
    placeholder: 'e.g. Snacks, Travel supplies, Tips, Insurance',
    icon: 'stop',
    color: 'bg-white/10 border-white/25 text-white/85',
    style: 'bg-gradient-to-br from-slate-500/25 to-sky-500/20 border-white/25 text-slate-200 shadow-slate-500/15',
    accent: 'bg-gradient-to-r from-slate-300 via-sky-300 to-transparent',
    ambient: 'bg-gradient-to-r from-slate-200/70 via-sky-300/50 to-transparent',
    anim: 'cat-anim-radar',
    rgb: [148, 163, 184],
    hex: '#94a3b8',
    titlePlaceholder: 'e.g. Travel Insurance · Luggage Storage · General Stop',
    providerPlaceholder: 'e.g. Provider or Service',
    locationPlaceholder: 'e.g. Address or Meeting Point',
    startLabel: 'Start',
    endLabel: 'End',
    linkLabelPlaceholder: 'e.g. Details',
    codePlaceholder: 'e.g. REF-10293',
    notePlaceholder: 'e.g. Helpful reminders, phone numbers, or backup notes...'
  }
};

export const CATEGORY_META = UNIFIED_CATEGORIES;

export const CATEGORY_KEY_ALIASES = {
  flights: 'flight',
  car: 'drive',
  transport: 'drive',
  restaurant: 'food',
  tickets: 'ticket',
  other: 'stop',
  custom: 'stop'
};

export const CUSTOM_CATEGORY_THEMES = {
  rose: {
    label: 'Rose Glow',
    color: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
    style: 'bg-gradient-to-br from-rose-500/25 to-pink-500/20 border-rose-400/40 text-rose-200 shadow-rose-500/15',
    accent: 'bg-gradient-to-r from-rose-400 via-pink-300 to-transparent',
    ambient: 'bg-gradient-to-r from-rose-400/85 via-pink-300/60 to-transparent',
    rgb: [251, 113, 133],
    hex: '#fb7185'
  },
  violet: {
    label: 'Cosmic Violet',
    color: 'bg-violet-500/15 border-violet-400/35 text-violet-300',
    style: 'bg-gradient-to-br from-violet-500/25 to-fuchsia-500/20 border-violet-400/40 text-violet-200 shadow-violet-500/15',
    accent: 'bg-gradient-to-r from-violet-400 via-fuchsia-300 to-transparent',
    ambient: 'bg-gradient-to-r from-violet-400/85 via-fuchsia-300/60 to-transparent',
    rgb: [167, 139, 250],
    hex: '#a78bfa'
  },
  cyan: {
    label: 'Ocean Cyan',
    color: 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300',
    style: 'bg-gradient-to-br from-cyan-500/25 to-sky-500/20 border-cyan-400/40 text-cyan-200 shadow-cyan-500/15',
    accent: 'bg-gradient-to-r from-cyan-400 via-sky-300 to-transparent',
    ambient: 'bg-gradient-to-r from-cyan-400/85 via-sky-300/60 to-transparent',
    rgb: [34, 211, 238],
    hex: '#22d3ee'
  },
  emerald: {
    label: 'Forest Mint',
    color: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
    style: 'bg-gradient-to-br from-emerald-500/25 to-lime-500/20 border-emerald-400/40 text-emerald-200 shadow-emerald-500/15',
    accent: 'bg-gradient-to-r from-emerald-400 via-lime-300 to-transparent',
    ambient: 'bg-gradient-to-r from-emerald-400/85 via-lime-300/60 to-transparent',
    rgb: [52, 211, 153],
    hex: '#34d399'
  },
  amber: {
    label: 'Golden Sun',
    color: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
    style: 'bg-gradient-to-br from-amber-500/25 to-yellow-500/20 border-amber-400/40 text-amber-200 shadow-amber-500/15',
    accent: 'bg-gradient-to-r from-amber-400 via-yellow-300 to-transparent',
    ambient: 'bg-gradient-to-r from-amber-400/85 via-yellow-300/60 to-transparent',
    rgb: [251, 191, 36],
    hex: '#fbbf24'
  },
  fuchsia: {
    label: 'Neon Fuchsia',
    color: 'bg-fuchsia-500/15 border-fuchsia-400/35 text-fuchsia-300',
    style: 'bg-gradient-to-br from-fuchsia-500/25 to-purple-500/20 border-fuchsia-400/40 text-fuchsia-200 shadow-fuchsia-500/15',
    accent: 'bg-gradient-to-r from-fuchsia-400 via-purple-300 to-transparent',
    ambient: 'bg-gradient-to-r from-fuchsia-400/85 via-purple-300/60 to-transparent',
    rgb: [232, 121, 249],
    hex: '#e879f9'
  }
};

export const CUSTOM_CATEGORY_ICON_OPTIONS = [
  { key: 'camera', label: 'Photo Spot' },
  { key: 'coffee', label: 'Coffee / Cafe' },
  { key: 'bag', label: 'Shopping' },
  { key: 'ticket', label: 'Show / Ticket' },
  { key: 'mountain', label: 'Hike / Nature' },
  { key: 'umbrella', label: 'Beach / Relax' },
  { key: 'music', label: 'Music / Nightlife' },
  { key: 'heart', label: 'Family / Date' },
  { key: 'star', label: 'Must-See' },
  { key: 'gift', label: 'Holiday / Special' },
  { key: 'plane', label: 'Flight / Airport' },
  { key: 'leaf', label: 'Park / Garden' }
];

export const CUSTOM_CATEGORY_ANIM_OPTIONS = [
  { key: 'cat-anim-sparkle', label: 'Starlight Sparkle' },
  { key: 'cat-anim-glide', label: 'Highway Glide' },
  { key: 'cat-anim-steam', label: 'Warm Steam Glow' },
  { key: 'cat-anim-compass', label: 'Compass Sway' },
  { key: 'cat-anim-float', label: 'Gentle Float' },
  { key: 'cat-anim-radar', label: 'Radar Ripple' },
  { key: 'cat-anim-bounce', label: 'Adventure Hop' },
  { key: 'cat-anim-spin', label: 'Cosmic Orbit' }
];

/**
 * Callback Registry (Connected by main.js so core stays one-way with zero circular imports)
 */
export const plannerHooks = {
  renderAll: () => {},
  renderDashboard: () => {},
  renderItinerary: () => {},
  renderBudget: () => {},
  renderReservations: () => {},
  setActiveTab: () => {},
  handleNestKnotDeepLink: () => {},
  requireUnlock: (fn) => {
    if (typeof fn === 'function') fn();
    return true;
  },
  updateLockUiIndicators: () => {},
  normalizeAppLock: (raw) => (raw && raw.enabled && raw.hash && raw.salt ? raw : null),
  updateBackdropForDay: () => {},
  syncLiveWeatherForActiveDay: () => {},
  prefetchAllDaysWeather: () => {},
  prefetchAllCardPhotos: () => {},
  checkAndCelebrateVacation: () => {},
  refreshExchangeRates: () => {},
  syncBudgetFromSources: () => {},
  scrollToTimelineEvent: () => {},
  scrollToReservationCard: () => {},
  scrollToBudgetRow: () => {},
  openCustomCategoriesModal: () => {},
  getReadinessStats: () => {
    let total = 0;
    let done = 0;
    (appStore.state?.checklists || []).forEach((g) => {
      total += (g?.items || []).length;
      done += (g?.items || []).filter((i) => i.done).length;
    });
    return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
  },
  normalizeReservationItem: (r) => r,
  normalizeTripBookiAndNotes: (rawTrip, isDefaultThanksgiving, base) => ({
    reservations: Array.isArray(rawTrip?.reservations)
      ? rawTrip.reservations
      : (isDefaultThanksgiving ? base.reservations : []),
    notes: typeof rawTrip?.notes === 'string' ? rawTrip.notes : '',
    notesHtml: typeof rawTrip?.notesHtml === 'string' ? rawTrip.notesHtml : ''
  }),
  normalizeBudgetState: (rawBudget, baseBudget) => ({
    ...baseBudget,
    ...(rawBudget || {})
  })
};

export function registerPlannerHooks(overrides = {}) {
  Object.assign(plannerHooks, overrides);
}

/**
 * Coalesced Dashboard Refresh Helper (Prevents Duplicate Renders Within the Same Frame)
 */
let dashboardRafId = null;
export function scheduleDashboardRefresh() {
  if (dashboardRafId !== null) return;
  dashboardRafId = requestAnimationFrame(() => {
    dashboardRafId = null;
    plannerHooks.renderDashboard();
  });
}

/**
 * ============================================================================
 * CALENDAR DATE PARSING & AUTOMATIC CHRONOLOGICAL DAY SORTING ENGINE
 * ============================================================================
 */
const DAY_SHORT_WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const DAY_FULL_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MONTH_LOOKUP = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
};

export function formatIsoDateParts(isoDate) {
  const m = String(isoDate || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(year, month - 1, day);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  const shortDay = DAY_SHORT_WEEKDAYS[dt.getDay()];
  const fullWeekday = DAY_FULL_WEEKDAYS[dt.getDay()];
  const shortMonth = DAY_SHORT_MONTHS[dt.getMonth()];
  const shortDate = `${shortMonth} ${day}`;
  return {
    isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    year,
    month,
    day,
    shortDay,
    fullWeekday,
    shortDate,
    fullDateLabel: `${fullWeekday}, ${shortDate}`
  };
}

function parseLooseDateToken(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  const isoMatch = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  const monMatch = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i);
  if (monMatch) {
    const month = DAY_MONTH_LOOKUP[monMatch[1].toLowerCase()];
    const day = Number(monMatch[2]);
    const year = monMatch[3] ? Number(monMatch[3]) : null;
    if (month && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  const slashMatch = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slashMatch) {
    const month = Number(slashMatch[1]);
    const day = Number(slashMatch[2]);
    let year = slashMatch[3] ? Number(slashMatch[3]) : null;
    if (year !== null && year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  return null;
}

export function inferIsoDateFromDay(day, fallbackYear = new Date().getFullYear()) {
  if (!day || typeof day !== 'object') return '';
  const validDirect = formatIsoDateParts(day.isoDate);
  if (validDirect) return validDirect.isoDate;

  const tok = parseLooseDateToken(day.shortDate) || parseLooseDateToken(day.title);
  if (!tok) return '';

  const year = tok.year || fallbackYear;
  const candidate = `${year}-${String(tok.month).padStart(2, '0')}-${String(tok.day).padStart(2, '0')}`;
  return formatIsoDateParts(candidate) ? candidate : '';
}

function backfillTripDayIsoDates(days, reservations = []) {
  if (!Array.isArray(days) || days.length === 0) return;

  let baseYear = new Date().getFullYear();
  for (const d of days) {
    const direct = formatIsoDateParts(d?.isoDate);
    if (direct) {
      baseYear = direct.year;
      break;
    }
    const tok = parseLooseDateToken(d?.shortDate) || parseLooseDateToken(d?.title);
    if (tok?.year) {
      baseYear = tok.year;
      break;
    }
  }
  if (Array.isArray(reservations)) {
    for (const r of reservations) {
      const m = String(r?.startDate || '').match(/^(\d{4})-\d{2}-\d{2}$/);
      if (m) {
        baseYear = Number(m[1]);
        break;
      }
    }
  }

  let runningYear = baseYear;
  let prevMonth = null;
  let prevDay = null;

  days.forEach((d) => {
    if (!d || typeof d !== 'object') return;
    const direct = formatIsoDateParts(d.isoDate);
    if (direct) {
      d.isoDate = direct.isoDate;
      runningYear = direct.year;
      prevMonth = direct.month;
      prevDay = direct.day;
      return;
    }

    const tok = parseLooseDateToken(d.shortDate) || parseLooseDateToken(d.title);
    if (!tok) {
      d.isoDate = '';
      return;
    }

    let yr = tok.year;
    if (yr === null) {
      if (prevMonth !== null && (tok.month < prevMonth || (tok.month === prevMonth && tok.day < prevDay))) {
        runningYear += 1;
      }
      yr = runningYear;
    } else {
      runningYear = yr;
    }

    const iso = `${yr}-${String(tok.month).padStart(2, '0')}-${String(tok.day).padStart(2, '0')}`;
    if (formatIsoDateParts(iso)) {
      d.isoDate = iso;
      prevMonth = tok.month;
      prevDay = tok.day;
    } else {
      d.isoDate = '';
    }
  });
}

/**
 * Arrange Trip Days Chronologically by Calendar Date (Earliest -> Latest)
 */
export function sortTripDaysByDate(trip = appStore.state, { focusDayId = null, renumberTitles = true } = {}) {
  if (!trip || !Array.isArray(trip.days) || trip.days.length === 0) return 0;

  const isActiveTrip = trip === appStore.state;
  const keepDayId = focusDayId || (isActiveTrip ? trip.days[appStore.activeCarouselIndex]?.id : null);
  const prevOrder = trip.days.map((d) => d.id).join('|');

  const indexed = trip.days.map((day, origIdx) => {
    const valid = formatIsoDateParts(day?.isoDate);
    day.isoDate = valid ? valid.isoDate : '';
    return { day, iso: day.isoDate, origIdx };
  });

  indexed.sort((a, b) => {
    if (a.iso && b.iso) {
      if (a.iso !== b.iso) return a.iso < b.iso ? -1 : 1;
      return a.origIdx - b.origIdx;
    }
    if (a.iso && !b.iso) return -1;
    if (!a.iso && b.iso) return 1;
    return a.origIdx - b.origIdx;
  });

  trip.days = indexed.map((entry) => entry.day);

  if (renumberTitles) {
    trip.days.forEach((day, idx) => {
      if (typeof day.title === 'string' && /^Day\s+\d+\b/i.test(day.title.trim())) {
        day.title = day.title.trim().replace(/^Day\s+\d+\b/i, `Day ${idx + 1}`);
      }
      if (!day.isoDate && typeof day.shortDay === 'string' && /^DAY\s+\d+$/i.test(day.shortDay.trim())) {
        day.shortDay = `DAY ${idx + 1}`;
      }
    });
  }

  const nextOrder = trip.days.map((d) => d.id).join('|');
  const nextFocusIdx = keepDayId
    ? Math.max(0, trip.days.findIndex((d) => d.id === keepDayId))
    : 0;

  if (isActiveTrip) {
    appStore.activeCarouselIndex = Math.min(nextFocusIdx, Math.max(0, trip.days.length - 1));
    if (prevOrder !== nextOrder) {
      const track = document.getElementById('carouselTrack');
      if (track) track.dataset.dayIds = '';
      const miniTrack = document.getElementById('dashMiniCarouselTrack');
      if (miniTrack) miniTrack.dataset.dayIds = '';
    }
  }

  return nextFocusIdx;
}

/**
 * Shared Utilities: ID Generator, HTML Escaping, Coordinates, Unified Categories & Map Links
 */
export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeLocationCoords(coords) {
  if (!coords || typeof coords !== 'object') return null;
  const lat = Number(coords.lat);
  const lng = Number(coords.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

export function resolveCategoryKey(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) return 'stop';
  if (UNIFIED_CATEGORIES[key]) return key;
  if (CATEGORY_KEY_ALIASES[key]) return CATEGORY_KEY_ALIASES[key];
  const customs = Array.isArray(appStore.state?.customCategories) ? appStore.state.customCategories : [];
  if (customs.some((c) => c?.id === key)) return key;
  return 'stop';
}

export function getAllCategories() {
  const merged = { ...UNIFIED_CATEGORIES };
  const customs = Array.isArray(appStore.state?.customCategories) ? appStore.state.customCategories : [];
  customs.forEach((cat) => {
    if (!cat?.id) return;
    const theme = CUSTOM_CATEGORY_THEMES[cat.theme] || CUSTOM_CATEGORY_THEMES.cyan;
    const label = String(cat.label || 'Custom').trim() || 'Custom';
    const shortLabel = label.length > 14 ? `${label.slice(0, 12).trim()}…` : label;
    merged[cat.id] = {
      id: cat.id,
      label,
      shortLabel,
      defaultName: label,
      placeholder: `e.g. ${label} receipt or booking`,
      icon: ICONS[cat.icon] ? cat.icon : 'star',
      color: theme.color,
      style: theme.style,
      accent: theme.accent,
      ambient: theme.ambient,
      anim: cat.anim || 'cat-anim-sparkle',
      rgb: theme.rgb,
      hex: theme.hex,
      titlePlaceholder: `e.g. ${label} Reservation`,
      providerPlaceholder: 'e.g. Vendor / Host / Details',
      locationPlaceholder: 'e.g. Address or Location',
      startLabel: 'Start',
      endLabel: 'End',
      linkLabelPlaceholder: `e.g. ${shortLabel}`,
      codePlaceholder: 'e.g. CONF-1029',
      notePlaceholder: `e.g. Notes or details for ${label.toLowerCase()}...`,
      isCustom: true
    };
  });
  return merged;
}

export function getCategoryMeta(categoryKey) {
  const resolved = resolveCategoryKey(categoryKey);
  const all = getAllCategories();
  return all[resolved] || UNIFIED_CATEGORIES.stop;
}

export function getStopMapUrl(locationStr) {
  const trimmed = String(locationStr || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
}

export function getStopLocationLabel(locationStr) {
  const trimmed = String(locationStr || '').trim();
  if (/^https?:\/\//i.test(trimmed)) return 'Open in Maps';
  return trimmed;
}

/**
 * Toast, Clipboard, Reusable Frosted Glass Modal & Delete Confirmation
 */
export function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  const colors = type === 'error'
    ? 'bg-rose-600/90 border-rose-400/40 text-white'
    : 'bg-[#191b22]/90 border-white/20 text-white';
  toast.className = `pointer-events-auto max-w-full px-4 py-2.5 rounded-2xl border backdrop-blur-xl shadow-2xl text-xs sm:text-sm font-medium animate-popIn ${colors}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    setTimeout(() => toast.remove(), 320);
  }, 2600);
}

export function copyTextToClipboard(text, successMsg = 'Copied!') {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(successMsg);
  } catch (err) {
    showToast('Unable to copy text', 'error');
  }
}

export function openModal({ title, bodyHtml, footerButtons = [] }) {
  const overlay = document.getElementById('modalOverlay');
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  const footer = document.getElementById('modalFooter');
  footer.innerHTML = '';

  footerButtons.forEach((btn) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = btn.label;
    if (btn.id) el.id = btn.id;
    if (btn.variant === 'primary') {
      el.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-orange-500 to-sky-500 hover:from-orange-400 hover:to-sky-400 text-white shadow-lg transition-all cursor-pointer';
    } else if (btn.variant === 'danger') {
      el.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-lg transition-all cursor-pointer';
    } else {
      el.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white/10 hover:bg-white/20 text-white/90 transition-all cursor-pointer';
    }
    el.addEventListener('click', btn.onClick);
    footer.appendChild(el);
  });

  overlay.classList.remove('hidden');
  overlay.classList.add('flex');
  document.body.style.overflow = 'hidden';
}

export function closeModal() {
  const overlay = document.getElementById('modalOverlay');
  overlay.classList.add('hidden');
  overlay.classList.remove('flex');
  document.body.style.overflow = '';
}

export function openConfirmDeleteModal({
  title = 'Confirm Delete',
  itemName = '',
  detail = 'This action cannot be undone.',
  confirmLabel = 'Yes, Delete',
  onConfirm
}) {
  openModal({
    title,
    bodyHtml: `
      <div class="py-3 text-center space-y-4">
        <div class="relative mx-auto w-16 h-16 flex items-center justify-center">
          <span class="absolute inset-0 rounded-full bg-rose-500/25 animate-ping"></span>
          <span class="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500/25 to-orange-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 shadow-lg shadow-rose-950/50 scale-110">
            ${ICONS.trash}
          </span>
        </div>
        <div class="space-y-1.5">
          <h4 class="text-base sm:text-lg font-semibold text-white">Are you sure?</h4>
          ${itemName ? `<div class="inline-block max-w-full px-3 py-1 rounded-xl bg-white/8 border border-white/12 text-xs sm:text-sm font-medium text-orange-200 truncate">"${esc(itemName)}"</div>` : ''}
          <p class="text-xs sm:text-sm text-white/65 leading-relaxed max-w-sm mx-auto">${esc(detail)}</p>
        </div>
      </div>
    `,
    footerButtons: [
      { label: 'No, Keep It', onClick: closeModal },
      {
        label: confirmLabel,
        variant: 'danger',
        onClick: () => {
          closeModal();
          if (typeof onConfirm === 'function') onConfirm();
        }
      }
    ]
  });
}

/**
 * Initial Thanksgiving Getaway Planner State
 */
export function createInitialState() {
  const trip = {
    id: 'trip-thanksgiving-default',
    stage: 'active',
    createdAt: Date.now(),
    customCategories: [],
    meta: {
      title: 'Welcome to your Thanksgiving Getaway',
      subtitle: 'Four days, three nights, three holiday experiences, and a full Palm Springs family day. Keep your schedule, checklist, notes, and estimated costs together.',
      tripLength: '4 days / 3 nights',
      firstDeparture: 'Friday · 4:00 PM',
      hotelPlan: '1 + 2 nights'
    },
    days: [
      {
        id: 'day-1',
        isoDate: '2026-11-27',
        shortDay: 'FRI',
        shortDate: 'Nov 27',
        temp: '68°F',
        location: 'Riverside, CA',
        locationFullName: 'Riverside, California, United States',
        locationCoords: { lat: 33.9806, lng: -117.3755 },
        locationVerified: true,
        landmark: 'Mission Inn Hotel Riverside California',
        cardLandmark: 'Mission Inn Festival of Lights Riverside',
        scene: 'lights',
        useScenePreset: true,
        customBgUrl: '',
        customCardUrl: '',
        title: 'Day 1 · Friday, Nov 27',
        subtitle: 'Riverside · Check in first, then Festival of Lights',
        tag: 'Hotel: Riverside',
        noteTitle: 'Parking',
        noteBody: "Mission Inn's visitor information lists public parking options, including advance parking. Reserve parking ahead if possible. Festival hours are 5–11 PM; it is closed Thanksgiving Day and Christmas Day.",
        events: [
          { id: 'e1-1', time: '4:00–5:30 PM', startMinutes: 16 * 60, durationMinutes: 90, isFixed: false, reservationMinutes: null, completed: false, category: 'drive', text: 'Leave home (West Covina / La Puente area). Allow extra time for holiday traffic.', location: 'West Covina, CA' },
          { id: 'e1-2', time: '5:30–6:00 PM', startMinutes: 17 * 60 + 30, durationMinutes: 30, isFixed: false, reservationMinutes: null, completed: false, category: 'hotel', text: 'Arrive at Riverside hotel, check in, unload luggage, and rest.', location: 'Downtown Riverside, CA' },
          { id: 'e1-3', time: '6:15–7:00 PM', startMinutes: 18 * 60 + 15, durationMinutes: 45, isFixed: false, reservationMinutes: null, completed: false, category: 'food', text: 'Dinner near downtown Riverside.', location: 'Main St Pedestrian Mall, Riverside, CA' },
          { id: 'e1-4', time: '7:15–9:15 PM', startMinutes: 19 * 60 + 15, durationMinutes: 120, isFixed: false, reservationMinutes: null, completed: false, category: 'highlight', text: 'Visit Mission Inn Festival of Lights. Enjoy the decorations and downtown atmosphere.', location: 'The Mission Inn Hotel & Spa, Riverside, CA' },
          { id: 'e1-5', time: '9:15–9:45 PM', startMinutes: 21 * 60 + 15, durationMinutes: 30, isFixed: false, reservationMinutes: null, completed: false, category: 'hotel', text: 'Walk or drive back to the hotel and get some rest.', location: 'Downtown Riverside, CA' }
        ]
      },
      {
        id: 'day-2',
        isoDate: '2026-11-28',
        shortDay: 'SAT',
        shortDate: 'Nov 28',
        temp: '74°F',
        location: 'Palm Desert, CA',
        locationFullName: 'Palm Desert, California, United States',
        locationCoords: { lat: 33.7222, lng: -116.3745 },
        locationVerified: true,
        landmark: 'Coachella Valley Palm Desert California',
        cardLandmark: 'The Living Desert Zoo Palm Desert',
        scene: 'desert',
        useScenePreset: false,
        customBgUrl: '',
        customCardUrl: '',
        title: 'Day 2 · Saturday, Nov 28',
        subtitle: 'Palm Desert · The Living Desert by day and night',
        tag: 'Hotel: Palm Desert',
        noteTitle: 'Ticket reminder',
        noteBody: 'The official Day + Night bundle is listed at $64.95 per adult and $49.95 per child ages 3–17. Under age 3 is free. Daytime guests must exit by 5 PM; WildLights entry starts at 6 PM. Check the date-specific ticket page before buying.',
        events: [
          { id: 'e2-1', time: '8:30–9:30 AM', startMinutes: 8 * 60 + 30, durationMinutes: 60, isFixed: false, reservationMinutes: null, completed: false, category: 'food', text: 'Breakfast, pack, and prepare for hotel checkout.', location: 'Downtown Riverside, CA' },
          { id: 'e2-2', time: '10:30 AM–12:00 PM', startMinutes: 10 * 60 + 30, durationMinutes: 90, isFixed: false, reservationMinutes: null, completed: false, category: 'drive', text: 'Check out of Riverside hotel. Drive to Palm Desert.', location: 'Palm Desert, CA' },
          { id: 'e2-3', time: '12:15–12:45 PM', startMinutes: 12 * 60 + 15, durationMinutes: 30, isFixed: false, reservationMinutes: null, completed: false, category: 'hotel', text: 'Arrive at Palm Desert hotel. Ask about early check-in or luggage storage. Keep valuables with you.', location: 'Palm Desert, CA' },
          { id: 'e2-4', time: '12:45–1:30 PM', startMinutes: 12 * 60 + 45, durationMinutes: 45, isFixed: false, reservationMinutes: null, completed: false, category: 'food', text: 'Lunch near the hotel or at the zoo, depending on timing.', location: '' },
          { id: 'e2-5', time: '1:30–4:45 PM', startMinutes: 13 * 60 + 30, durationMinutes: 195, isFixed: false, reservationMinutes: null, completed: false, category: 'explore', text: 'Explore The Living Desert Zoo and Gardens. Prioritize the animals and exhibits your family wants to see.', location: 'The Living Desert Zoo and Gardens, Palm Desert, CA' },
          { id: 'e2-6', time: '5:00–5:15 PM', startMinutes: 17 * 60, durationMinutes: 15, isFixed: true, reservationMinutes: 17 * 60, completed: false, category: 'stop', text: 'Everyone must exit the zoo for the daytime break.', location: 'The Living Desert Zoo and Gardens, Palm Desert, CA' },
          { id: 'e2-7', time: '5:15–5:45 PM', startMinutes: 17 * 60 + 15, durationMinutes: 30, isFixed: false, reservationMinutes: null, completed: false, category: 'hotel', text: 'Hotel check-in / rest / change clothes. Choose a hotel close to the zoo.', location: 'Palm Desert, CA' },
          { id: 'e2-8', time: '6:00–8:15 PM', startMinutes: 18 * 60, durationMinutes: 135, isFixed: true, reservationMinutes: 18 * 60, completed: false, category: 'highlight', text: 'Return for WildLights. Last admission is 8:30 PM; event ends at 9:00 PM.', location: 'The Living Desert Zoo and Gardens, Palm Desert, CA' },
          { id: 'e2-9', time: '8:30–9:00 PM', startMinutes: 20 * 60 + 30, durationMinutes: 30, isFixed: false, reservationMinutes: null, completed: false, category: 'hotel', text: 'Return to hotel. Stay in the same Palm Desert hotel Saturday and Sunday nights.', location: 'Palm Desert, CA' }
        ]
      },
      {
        id: 'day-3',
        isoDate: '2026-11-29',
        shortDay: 'SUN',
        shortDate: 'Nov 29',
        temp: '71°F',
        location: 'Palm Springs, CA',
        locationFullName: 'Palm Springs, California, United States',
        locationCoords: { lat: 33.8303, lng: -116.5453 },
        locationVerified: true,
        landmark: 'Palm Springs Aerial Tramway Mount San Jacinto',
        cardLandmark: 'Palm Springs California mountains',
        scene: 'tram',
        useScenePreset: false,
        customBgUrl: '',
        customCardUrl: '',
        title: 'Day 3 · Sunday, Nov 29',
        subtitle: 'Palm Springs · Museum, lunch, garden, tram, and dinner',
        tag: 'Hotel: Palm Desert',
        noteTitle: 'Mountain reminder',
        noteBody: 'The Mountain Station is 8,516 ft high and can be 30–40°F colder than the desert floor. Snow is possible in November, but it is not guaranteed. Bring warm layers for everyone, especially the baby. Check the Tram Cam and forecast a day or two before.',
        events: [
          { id: 'e3-1', time: '9:00–9:45 AM', startMinutes: 9 * 60, durationMinutes: 45, isFixed: false, reservationMinutes: null, completed: false, category: 'drive', text: 'Breakfast and drive to Palm Springs.', location: 'Palm Desert, CA' },
          { id: 'e3-2', time: '10:00 AM–12:00 PM', startMinutes: 10 * 60, durationMinutes: 120, isFixed: false, reservationMinutes: null, completed: false, category: 'explore', text: 'Visit Palm Springs Air Museum (open daily 10 AM–5 PM; admission applies).', location: 'Palm Springs Air Museum, Palm Springs, CA' },
          { id: 'e3-3', time: '12:15–1:15 PM', startMinutes: 12 * 60 + 15, durationMinutes: 60, isFixed: false, reservationMinutes: null, completed: false, category: 'food', text: "Lunch in Palm Springs. A downtown family-friendly option is Sherman's Deli & Bakery; another is Elmer's Restaurant.", location: "Sherman's Deli & Bakery, Palm Springs, CA" },
          { id: 'e3-4', time: '1:30–2:45 PM', startMinutes: 13 * 60 + 30, durationMinutes: 75, isFixed: false, reservationMinutes: null, completed: false, category: 'explore', text: 'Visit Moorten Botanical Garden (season hours 10 AM–4 PM, closed Wednesday).', location: 'Moorten Botanical Garden, Palm Springs, CA' },
          { id: 'e3-5', time: '3:00–3:45 PM', startMinutes: 15 * 60, durationMinutes: 45, isFixed: false, reservationMinutes: null, completed: false, category: 'drive', text: 'Drive to the Tramway Valley Station, park, use restrooms, and get warm layers ready.', location: 'Palm Springs Aerial Tramway, Palm Springs, CA' },
          { id: 'e3-6', time: '3:45–4:30 PM', startMinutes: 15 * 60 + 45, durationMinutes: 45, isFixed: false, reservationMinutes: null, completed: false, category: 'highlight', text: 'Ride the Palm Springs Aerial Tramway up. Aim for daylight views and sunset from the Mountain Station.', location: 'Palm Springs Aerial Tramway, Palm Springs, CA' },
          { id: 'e3-7', time: '5:15–6:45 PM', startMinutes: 17 * 60 + 15, durationMinutes: 90, isFixed: true, reservationMinutes: 17 * 60 + 15, completed: false, category: 'food', text: 'Dinner at Peaks Restaurant at the top. Reserve a table in advance; dinner seating is listed from 5 PM to 7:45 PM.', location: 'Peaks Restaurant, Palm Springs, CA' },
          { id: 'e3-8', time: '6:45–8:15 PM', startMinutes: 18 * 60 + 45, durationMinutes: 90, isFixed: false, reservationMinutes: null, completed: false, category: 'explore', text: 'Enjoy the night views, observation decks, and indoor areas. Take the tram down with plenty of time before the 9:30 PM last car.', location: '' },
          { id: 'e3-9', time: '8:30–9:15 PM', startMinutes: 20 * 60 + 30, durationMinutes: 45, isFixed: false, reservationMinutes: null, completed: false, category: 'hotel', text: 'Return to Palm Desert hotel.', location: 'Palm Desert, CA' }
        ]
      },
      {
        id: 'day-4',
        isoDate: '2026-11-30',
        shortDay: 'MON',
        shortDate: 'Nov 30',
        temp: '69°F',
        location: 'Cherry Valley, CA',
        locationFullName: 'Cherry Valley, California, United States',
        locationCoords: { lat: 33.9722, lng: -116.9772 },
        locationVerified: true,
        landmark: 'San Bernardino National Forest California',
        cardLandmark: 'Pine Forest Christmas Lights Cherry Valley',
        scene: 'farm',
        useScenePreset: true,
        customBgUrl: '',
        customCardUrl: '',
        title: 'Day 4 · Monday, Nov 30',
        subtitle: 'Cherry Valley · 123 Farm Christmas Nights · Home',
        tag: 'Check out',
        noteTitle: 'Monday detail',
        noteBody: "Santa's Workshop is not listed for Nov 30. Weekday Christmas Nights admission is listed from 5–10 PM. Buy date-specific tickets ahead; gate tickets may not be available.",
        events: [
          { id: 'e4-1', time: '8:30–9:30 AM', startMinutes: 8 * 60 + 30, durationMinutes: 60, isFixed: false, reservationMinutes: null, completed: false, category: 'food', text: 'Breakfast and pack.', location: 'Palm Desert, CA' },
          { id: 'e4-2', time: '10:30–11:00 AM', startMinutes: 10 * 60 + 30, durationMinutes: 30, isFixed: true, reservationMinutes: 10 * 60 + 30, completed: false, category: 'hotel', text: 'Check out of Palm Desert hotel.', location: 'Palm Desert, CA' },
          { id: 'e4-3', time: '11:30 AM–2:30 PM', startMinutes: 11 * 60 + 30, durationMinutes: 180, isFixed: false, reservationMinutes: null, completed: false, category: 'explore', text: 'Relaxed lunch, shopping, or a short family stop. Keep this part flexible.', location: '' },
          { id: 'e4-4', time: '2:45–4:15 PM', startMinutes: 14 * 60 + 45, durationMinutes: 90, isFixed: false, reservationMinutes: null, completed: false, category: 'drive', text: 'Drive toward Cherry Valley. Allow extra time for traffic and a baby break.', location: 'Cherry Valley, CA' },
          { id: 'e4-5', time: '5:00–7:30 PM', startMinutes: 17 * 60, durationMinutes: 150, isFixed: true, reservationMinutes: 17 * 60, completed: false, category: 'highlight', text: 'Visit 123 Farm Christmas Nights. Monday weekday hours are 5–10 PM. Wander through the Christmas village and lights.', location: '123 Farm, Cherry Valley, CA' },
          { id: 'e4-6', time: '7:30–8:00 PM', startMinutes: 19 * 60 + 30, durationMinutes: 30, isFixed: false, reservationMinutes: null, completed: false, category: 'food', text: 'Snack or early dinner at the farm, then start driving home.', location: '123 Farm, Cherry Valley, CA' },
          { id: 'e4-7', time: '8:15–9:45 PM', startMinutes: 20 * 60 + 15, durationMinutes: 90, isFixed: false, reservationMinutes: null, completed: false, category: 'drive', text: 'Estimated arrival home, depending on traffic and stops.', location: 'West Covina, CA' }
        ]
      }
    ],
    checklists: [
      {
        id: 'bookings',
        title: 'Bookings & reservations',
        icon: 'ticket',
        theme: 'orange',
        items: [
          { id: 'b1', text: 'Riverside hotel · Nov 27', done: false },
          { id: 'b2', text: 'Palm Desert hotel · Nov 28–30 (2 nights)', done: false },
          { id: 'b3', text: 'WildLights Day + Night bundle · Nov 28', done: false },
          { id: 'b4', text: '123 Farm tickets · Nov 30', done: false },
          { id: 'b5', text: 'Peaks Restaurant dinner reservation · Nov 29', done: false },
          { id: 'b6', text: 'Tramway tickets · Nov 29', done: false },
          { id: 'b7', text: 'Mission Inn parking plan / reservation', done: false }
        ]
      },
      {
        id: 'prep',
        title: 'Before leaving',
        icon: 'suitcase',
        theme: 'sky',
        items: [
          { id: 'p1', text: 'Confirm hotel check-in and late checkout times', done: false },
          { id: 'p2', text: 'Download tickets and save confirmation emails', done: false },
          { id: 'p3', text: 'Check mountain forecast and Tram Cam', done: false },
          { id: 'p4', text: 'Check traffic and event updates', done: false },
          { id: 'p5', text: 'Pack warm jackets, hats, and blankets', done: false },
          { id: 'p6', text: 'Pack stroller and baby carrier', done: false },
          { id: 'p7', text: 'Pack diapers, wipes, bottles/feeding supplies, and extra clothes', done: false },
          { id: 'p8', text: 'Bring phone chargers / power bank', done: false },
          { id: 'p9', text: 'Bring car seat and check installation', done: false },
          { id: 'p10', text: 'Bring snacks, water, and basic medicine', done: false },
          { id: 'p11', text: 'Keep valuables out of the car during hotel luggage drop', done: false },
          { id: 'p12', text: 'Check baby-friendly breaks into drive times', done: false },
          { id: 'p13', text: 'Check all event dates and entry times one day before', done: false }
        ]
      }
    ],
    budget: {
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
      infants: 1,
      travelers: [
        { id: 'trv-1', name: 'Traveler 1', group: 'adult', color: 'sky', avatar: 'bear', address: '', estShare: null, dietary: '', gearNeeds: '', loyalty: '', notes: '', docReady: false },
        { id: 'trv-2', name: 'Traveler 2', group: 'adult', color: 'orange', avatar: 'cat', address: '', estShare: null, dietary: '', gearNeeds: '', loyalty: '', notes: '', docReady: false },
        { id: 'trv-3', name: 'Baby', group: 'infant', color: 'rose', avatar: 'chick', address: '', estShare: null, dietary: '', gearNeeds: 'Car seat · Stroller', loyalty: '', notes: '', docReady: false }
      ],
      items: [
        { id: 'cost-1', category: 'hotel', label: 'Hotels (3 nights total)', currency: 'USD', estimated: 450, final: null, finalEntries: [], note: 'Riverside (1 night) + Palm Desert (2 nights)' },
        { id: 'cost-2', category: 'food', label: 'Food estimate', currency: 'USD', estimated: 250, final: null, finalEntries: [], note: 'Dinners, lunches, and snacks' },
        { id: 'cost-3', category: 'drive', label: 'Gas / parking', currency: 'USD', estimated: 120, final: null, finalEntries: [], note: 'Fuel and Mission Inn advance parking' },
        { id: 'cost-4', category: 'ticket', label: 'Tickets / activities', currency: 'USD', estimated: 100, final: null, finalEntries: [], note: 'Zoo, Tramway, Air Museum, 123 Farm' }
      ]
    },
    reservations: [
      {
        id: 'res-1',
        type: 'hotel',
        status: 'pending',
        title: 'Riverside Hotel (1 Night)',
        provider: 'Near Downtown Riverside',
        location: 'Downtown Riverside, CA',
        startDate: '2026-11-27',
        startTime: '17:30',
        endDate: '2026-11-28',
        endTime: '10:30',
        checkIn: 'Fri, Nov 27 · 5:30 PM',
        checkOut: 'Sat, Nov 28 · 10:30 AM',
        confirmationNumber: '',
        bookingUrl: '',
        bookingLinkLabel: '',
        notes: 'Check in first, unload luggage, and rest before Festival of Lights.'
      },
      {
        id: 'res-2',
        type: 'hotel',
        status: 'pending',
        title: 'Palm Desert Hotel (2 Nights)',
        provider: 'Close to The Living Desert',
        location: 'Palm Desert, CA',
        startDate: '2026-11-28',
        startTime: '15:00',
        endDate: '2026-11-30',
        endTime: '10:30',
        checkIn: 'Sat, Nov 28 · 3:00 PM',
        checkOut: 'Mon, Nov 30 · 10:30 AM',
        confirmationNumber: '',
        bookingUrl: '',
        bookingLinkLabel: '',
        notes: 'Ask about early check-in or luggage storage on Saturday around 12:15 PM.'
      },
      {
        id: 'res-mission-inn',
        type: 'ticket',
        status: 'pending',
        title: 'Mission Inn Festival of Lights',
        provider: 'Festival & Advance Parking Info',
        location: 'Downtown Riverside, CA',
        startDate: '2026-11-27',
        startTime: '17:00',
        endDate: '2026-11-27',
        endTime: '23:00',
        checkIn: 'Fri, Nov 27 · 5:00 PM',
        checkOut: 'Fri, Nov 27 · 11:00 PM',
        confirmationNumber: '',
        bookingUrl: 'https://www.missioninn.com/festival-of-lights/plan-your-visit/',
        bookingLinkLabel: 'Mission Inn',
        notes: 'Reserve advance parking if possible; closed Thanksgiving & Christmas Day.'
      },
      {
        id: 'res-3',
        type: 'ticket',
        status: 'pending',
        title: 'WildLights Day + Night Bundle',
        provider: 'The Living Desert · 2 Adults, 1 Infant',
        location: 'Palm Desert, CA',
        startDate: '2026-11-28',
        startTime: '13:30',
        endDate: '2026-11-28',
        endTime: '21:00',
        checkIn: 'Sat, Nov 28 · 1:30 PM',
        checkOut: 'Sat, Nov 28 · 9:00 PM',
        confirmationNumber: '',
        bookingUrl: 'https://www.livingdesert.org/events/wildlights-2026/2026-11-28/',
        bookingLinkLabel: 'WildLights',
        notes: 'Zoo until 5 PM · WildLights 6–9 PM (last entry 8:30 PM). Check date-specific tickets.'
      },
      {
        id: 'res-tramway',
        type: 'ticket',
        status: 'pending',
        title: 'Palm Springs Aerial Tramway',
        provider: 'Mountain Station (8,516 ft)',
        location: 'Palm Springs, CA (8,516 ft)',
        startDate: '2026-11-29',
        startTime: '15:45',
        endDate: '2026-11-29',
        endTime: '21:30',
        checkIn: 'Sun, Nov 29 · 3:45 PM',
        checkOut: 'Sun, Nov 29 · 9:30 PM',
        confirmationNumber: '',
        bookingUrl: 'https://pstramway.com/tickets/',
        bookingLinkLabel: 'Tram',
        notes: 'Mountain Station is 30–40°F colder; pack warm layers. Last tram down 9:30 PM.'
      },
      {
        id: 'res-4',
        type: 'food',
        status: 'pending',
        title: 'Peaks Restaurant · Sunset Dinner',
        provider: 'Mountain Station · Party of 3',
        location: 'Mountain Station, Palm Springs',
        startDate: '2026-11-29',
        startTime: '17:15',
        endDate: '2026-11-29',
        endTime: '18:45',
        checkIn: 'Sun, Nov 29 · 5:15 PM',
        checkOut: 'Sun, Nov 29 · 6:45 PM',
        confirmationNumber: '',
        bookingUrl: 'https://pstramway.com/dining/',
        bookingLinkLabel: 'Peaks Dining',
        notes: 'Advance table reservations strongly recommended for sunset seating (5:00–7:45 PM).'
      },
      {
        id: 'res-air-museum',
        type: 'ticket',
        status: 'pending',
        title: 'Palm Springs Air Museum',
        provider: 'General Admission',
        location: 'Palm Springs, CA',
        startDate: '2026-11-29',
        startTime: '10:00',
        endDate: '2026-11-29',
        endTime: '17:00',
        checkIn: 'Sun, Nov 29 · 10:00 AM',
        checkOut: 'Sun, Nov 29 · 5:00 PM',
        confirmationNumber: '',
        bookingUrl: 'https://palmspringsairmuseum.org/visit/',
        bookingLinkLabel: 'Air Museum',
        notes: 'Open daily 10 AM – 5 PM; admission applies; great morning family stop.'
      },
      {
        id: 'res-moorten',
        type: 'ticket',
        status: 'pending',
        title: 'Moorten Botanical Garden',
        provider: 'Historic Desert Garden & Cactarium',
        location: 'Palm Springs, CA',
        startDate: '2026-11-29',
        startTime: '13:30',
        endDate: '2026-11-29',
        endTime: '16:00',
        checkIn: 'Sun, Nov 29 · 1:30 PM',
        checkOut: 'Sun, Nov 29 · 4:00 PM',
        confirmationNumber: '',
        bookingUrl: 'https://www.moortenbotanicalgarden.com/',
        bookingLinkLabel: 'Moorten Garden',
        notes: 'Season hours 10 AM – 4 PM (Closed Wed). Historic desert botanical garden & Cactarium.'
      },
      {
        id: 'res-5',
        type: 'ticket',
        status: 'pending',
        title: '123 Farm Christmas Nights',
        provider: 'Weekday Admission',
        location: 'Cherry Valley, CA',
        startDate: '2026-11-30',
        startTime: '17:00',
        endDate: '2026-11-30',
        endTime: '22:00',
        checkIn: 'Mon, Nov 30 · 5:00 PM',
        checkOut: 'Mon, Nov 30 · 10:00 PM',
        confirmationNumber: '',
        bookingUrl: 'https://ticket.123farm.com/xmas',
        bookingLinkLabel: '123 Farm',
        notes: 'Buy date-specific tickets online; gate tickets may not be available.'
      }
    ],
    notes: '',
    notesHtml: ''
  };
  normalizeTripSchedules(trip);
  return trip;
}

/**
 * Create a Fresh Default Trip Template when User Starts a New Trip
 */
export function createNewDefaultTrip({
  title = 'My New Getaway',
  subtitle = 'A fresh travel itinerary ready for new destinations, stops, and memories.',
  stage = 'planning',
  tripLength = '3 days / 2 nights',
  firstDeparture = 'Friday · 9:00 AM',
  hotelPlan = '2 nights',
  startDate = '',
  startLocation = 'San Diego, CA',
  startLocationFullName = 'San Diego, California, United States',
  startLocationCoords = { lat: 32.7157, lng: -117.1611 }
} = {}) {
  const loc = String(startLocation || '').trim() || 'San Diego, CA';
  const safeCoords = normalizeLocationCoords(startLocationCoords);
  const fullLoc = String(startLocationFullName || '').trim() || loc;
  const dateParts = formatIsoDateParts(startDate);

  const trip = {
    id: uid('trip'),
    stage: normalizeTripStage(stage),
    createdAt: Date.now(),
    customCategories: [],
    meta: {
      title,
      subtitle,
      tripLength,
      firstDeparture,
      hotelPlan
    },
    days: [
      {
        id: uid('day'),
        isoDate: dateParts ? dateParts.isoDate : '',
        shortDay: dateParts ? dateParts.shortDay : 'DAY 1',
        shortDate: dateParts ? dateParts.shortDate : 'Arrival',
        temp: '--°F',
        location: loc,
        locationFullName: fullLoc,
        locationCoords: safeCoords,
        locationVerified: Boolean(safeCoords),
        landmark: fullLoc,
        cardLandmark: `${fullLoc} sightseeing`,
        scene: 'beach',
        useScenePreset: false,
        customBgUrl: '',
        customCardUrl: '',
        title: dateParts ? `Day 1 · ${dateParts.fullDateLabel}` : `Day 1 · Arrive in ${loc}`,
        subtitle: `${loc} · Check in, explore & kick off the trip`,
        tag: `Hotel: ${loc}`,
        noteTitle: 'Arrival tip',
        noteBody: 'Confirm your hotel check-in window, parking options, and dinner reservations ahead of time.',
        events: [
          { id: uid('ev'), time: firstDeparture || '9:00 AM', startMinutes: 9 * 60, durationMinutes: 120, isFixed: false, reservationMinutes: null, completed: false, category: 'drive', text: `Depart for ${loc}. Allow buffer time for traffic and scenic stops.`, location: loc, locationCoords: safeCoords },
          { id: uid('ev'), time: '3:00–4:00 PM', startMinutes: 15 * 60, durationMinutes: 60, isFixed: false, reservationMinutes: null, completed: false, category: 'hotel', text: `Check in to your ${loc} hotel, drop off luggage, and freshen up.`, location: loc, locationCoords: safeCoords },
          { id: uid('ev'), time: '6:00–7:30 PM', startMinutes: 18 * 60, durationMinutes: 90, isFixed: false, reservationMinutes: null, completed: false, category: 'food', text: `Welcome dinner and evening stroll around ${loc}.`, location: loc, locationCoords: safeCoords }
        ]
      }
    ],
    checklists: [
      {
        id: 'bookings',
        title: 'Bookings & reservations',
        icon: 'ticket',
        theme: 'orange',
        items: [
          { id: uid('c'), text: `Book hotel / stay in ${loc}`, done: false },
          { id: uid('c'), text: 'Reserve main activities & tickets', done: false },
          { id: uid('c'), text: 'Book dinner reservations', done: false }
        ]
      },
      {
        id: 'prep',
        title: 'Before leaving',
        icon: 'suitcase',
        theme: 'sky',
        items: [
          { id: uid('c'), text: 'Check weather forecast & pack layers', done: false },
          { id: uid('c'), text: 'Download tickets & hotel confirmations', done: false },
          { id: uid('c'), text: 'Pack phone chargers, power bank & essentials', done: false }
        ]
      }
    ],
    budget: {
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
      travelers: [
        { id: uid('trv'), name: 'Traveler 1', group: 'adult', color: 'sky', avatar: 'bear', address: '', estShare: null, dietary: '', gearNeeds: '', loyalty: '', notes: '', docReady: false },
        { id: uid('trv'), name: 'Traveler 2', group: 'adult', color: 'orange', avatar: 'cat', address: '', estShare: null, dietary: '', gearNeeds: '', loyalty: '', notes: '', docReady: false }
      ],
      items: [
        { id: uid('cost'), category: 'hotel', label: 'Hotels / Stays', currency: 'USD', estimated: 350, final: null, finalEntries: [], note: hotelPlan },
        { id: uid('cost'), category: 'food', label: 'Food & Dining', currency: 'USD', estimated: 180, final: null, finalEntries: [], note: 'Meals, coffee, and snacks' },
        { id: uid('cost'), category: 'drive', label: 'Gas / Transit / Parking', currency: 'USD', estimated: 80, final: null, finalEntries: [], note: 'Fuel and local parking' },
        { id: uid('cost'), category: 'ticket', label: 'Activities & Tickets', currency: 'USD', estimated: 100, final: null, finalEntries: [], note: 'Attractions and tours' }
      ]
    },
    reservations: [],
    notes: '',
    notesHtml: ''
  };
  normalizeTripSchedules(trip);
  return trip;
}

/**
 * Shared Application State Store
 */
const initialTrip = createInitialState();

export const appStore = {
  trips: [initialTrip],
  activeTripId: initialTrip.id,
  state: initialTrip,
  nestknotProfiles: [],           // Family profiles pushed from parent NestKnot shell (for 1-tap Traveler import)
  appLock: null,                  // Optional persisted { enabled, mode: 'pin'|'password', salt, hash, updatedAt }
  isAppUnlocked: false,           // Memory-only: always resets to false on page refresh
  activeTab: 'dashboard',         // 'dashboard' | 'schedule' | 'mapify' | 'booki' | 'budget' | 'checklist'
  activeWeatherData: null,        // Latest live weather + timezone for active day
  activeCarouselIndex: 0,
  showAllDays: false,
  weatherPanelExpanded: true,
  bookiPanelExpanded: true,
  notesPanelExpanded: true,
  checklistPanelExpanded: true,
  checklistStatusFilter: 'all',   // 'all' | 'todo' | 'done' | 'priority'
  checklistTravelerFilter: 'all', // 'all' | 'shared' | <travelerId>
  expandedBudgetIds: new Set(),
  budgetActiveTab: 'expenses',    // 'expenses' | 'travelers' | 'split'
  budgetSourceFilter: 'all',      // 'all' | 'manual' | 'booki' | 'schedule'
  vaultTypeFilter: 'all',
  vaultStatusFilter: 'all',
  currentBackdropUrl: '',
  justShiftedEventIds: new Set(),
  justCompletedEventId: null,
  justMovedReservationId: null,
  justHighlightedBudgetId: null,
  justHighlightedResId: null,
  justCheckedItemId: null,
  justCompletedGroupId: null
};

/**
 * ============================================================================
 * TWO-WAY NESTKNOT PARENT BRIDGE (SAFE NO-OP WHEN OPENED STANDALONE)
 * ============================================================================
 */
let parentSyncTimer = null;
let pendingNestKnotDeepLink = null;
let hasSignaledReadyToParent = false;

export function isEmbeddedInNestKnot() {
  try {
    return typeof window !== 'undefined' && Boolean(window.parent && window.parent !== window);
  } catch (_) {
    return false;
  }
}

function getParentTargetOrigin() {
  try {
    return window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : '*';
  } catch (_) {
    return '*';
  }
}

function postToNestKnotParent(message) {
  if (!isEmbeddedInNestKnot() || !message) return false;
  try {
    window.parent.postMessage(message, getParentTargetOrigin());
    return true;
  } catch (err) {
    return false;
  }
}

export function emitStateToNestKnotParent(payloadStr = null, { immediate = false } = {}) {
  if (!isEmbeddedInNestKnot()) return;

  const dispatch = () => {
    try {
      const payload = typeof payloadStr === 'string' && payloadStr.length > 10
        ? payloadStr
        : serializeStateForCloud();
      postToNestKnotParent({
        type: 'NESTVACA_STATE_SYNC',
        householdId: activeHouseholdId,
        payload,
        updatedAt: Date.now()
      });
    } catch (_) {
      // Ignore serialization error during early boot
    }
  };

  if (immediate) {
    clearTimeout(parentSyncTimer);
    dispatch();
    return;
  }

  clearTimeout(parentSyncTimer);
  parentSyncTimer = setTimeout(dispatch, 180);
}

export function requestNestKnotAction(actionType, data = {}) {
  if (!isEmbeddedInNestKnot()) {
    showToast('Open NestVaca inside NestKnot to use this action', 'error');
    return false;
  }
  return postToNestKnotParent({
    type: 'NESTVACA_ACTION',
    actionType,
    data
  });
}

export function notifyNestKnotReady() {
  if (!isEmbeddedInNestKnot()) return;
  hasSignaledReadyToParent = true;
  postToNestKnotParent({
    type: 'NESTVACA_READY',
    householdId: activeHouseholdId
  });
  emitStateToNestKnotParent(null, { immediate: true });
}

export function flushPendingNestKnotDeepLink() {
  if (!pendingNestKnotDeepLink) return;
  const link = pendingNestKnotDeepLink;
  pendingNestKnotDeepLink = null;
  if (typeof plannerHooks.handleNestKnotDeepLink === 'function') {
    plannerHooks.handleNestKnotDeepLink(link);
  }
}

export function syncActiveTripRef() {
  const found = appStore.trips.find((t) => t.id === appStore.activeTripId);
  if (found) {
    appStore.state = found;
  } else {
    if (appStore.trips.length === 0) appStore.trips = [createInitialState()];
    appStore.activeTripId = appStore.trips[0].id;
    appStore.state = appStore.trips[0];
  }
}

export function normalizeTripObject(rawTrip, fallbackIdx = 0) {
  const isDefaultThanksgiving = fallbackIdx === 0 && rawTrip?.id === 'trip-thanksgiving-default';
  const base = isDefaultThanksgiving
    ? createInitialState()
    : createNewDefaultTrip();
  const rawDays = Array.isArray(rawTrip?.days) ? rawTrip.days : base.days;
  const normalizedDays = rawDays.map((d) => {
    const safeCoords = normalizeLocationCoords(d?.locationCoords);
    return {
      ...d,
      isoDate: typeof d?.isoDate === 'string' ? d.isoDate.trim() : '',
      locationCoords: safeCoords,
      locationFullName: typeof d?.locationFullName === 'string' ? d.locationFullName : '',
      locationVerified: Boolean(safeCoords && d?.locationVerified !== false)
    };
  });

  const bookiNotes = plannerHooks.normalizeTripBookiAndNotes(rawTrip, isDefaultThanksgiving, base);
  const normalizedBudget = plannerHooks.normalizeBudgetState(rawTrip?.budget, base.budget);

  backfillTripDayIsoDates(normalizedDays, bookiNotes.reservations);

  const merged = {
    ...base,
    ...rawTrip,
    id: rawTrip?.id || uid('trip'),
    stage: normalizeTripStage(rawTrip?.stage || base.stage || 'active'),
    createdAt: rawTrip?.createdAt || Date.now(),
    customCategories: Array.isArray(rawTrip?.customCategories) ? rawTrip.customCategories : [],
    meta: { ...base.meta, ...(rawTrip?.meta || {}) },
    days: normalizedDays,
    checklists: Array.isArray(rawTrip?.checklists) ? rawTrip.checklists : base.checklists,
    budget: normalizedBudget,
    reservations: bookiNotes.reservations,
    notes: bookiNotes.notes,
    notesHtml: bookiNotes.notesHtml
  };
  delete merged.links;
  sortTripDaysByDate(merged, { renumberTitles: false });
  normalizeTripSchedules(merged);
  return merged;
}

export function applyParsedPayload(parsed) {
  if (!parsed || typeof parsed !== 'object') return false;

  appStore.appLock = plannerHooks.normalizeAppLock(parsed.appLock);

  if (Array.isArray(parsed.trips) && parsed.trips.length > 0) {
    appStore.trips = parsed.trips.map((t, idx) => normalizeTripObject(t, idx));
    appStore.activeTripId = appStore.trips.some((t) => t.id === parsed.activeTripId)
      ? parsed.activeTripId
      : appStore.trips[0].id;
    syncActiveTripRef();
    plannerHooks.syncBudgetFromSources({ silent: true });
    if (appStore.activeCarouselIndex >= appStore.state.days.length) {
      appStore.activeCarouselIndex = Math.max(0, appStore.state.days.length - 1);
    }
    return true;
  }
  if (parsed.meta && Array.isArray(parsed.days)) {
    const migrated = normalizeTripObject({ ...parsed, id: 'trip-thanksgiving-default' }, 0);
    appStore.trips = [migrated];
    appStore.activeTripId = migrated.id;
    syncActiveTripRef();
    plannerHooks.syncBudgetFromSources({ silent: true });
    if (appStore.activeCarouselIndex >= appStore.state.days.length) {
      appStore.activeCarouselIndex = Math.max(0, appStore.state.days.length - 1);
    }
    return true;
  }
  return false;
}

export function refreshTripTravelRoutes() {
  computeTripTravelLegs(appStore.state, () => {
    plannerHooks.renderItinerary();
    scheduleDashboardRefresh();
  });
}

export function switchToTrip(tripId, silent = false) {
  const target = appStore.trips.find((t) => t.id === tripId);
  if (!target) return;
  appStore.activeTripId = target.id;
  syncActiveTripRef();
  appStore.activeCarouselIndex = 0;
  appStore.activeWeatherData = null;
  appStore.showAllDays = false;
  appStore.vaultTypeFilter = 'all';
  appStore.vaultStatusFilter = 'all';
  appStore.checklistStatusFilter = 'all';
  appStore.checklistTravelerFilter = 'all';
  appStore.budgetActiveTab = 'expenses';
  appStore.budgetSourceFilter = 'all';
  appStore.expandedBudgetIds.clear();

  const track = document.getElementById('carouselTrack');
  if (track) track.dataset.dayIds = '';
  const miniTrack = document.getElementById('dashMiniCarouselTrack');
  if (miniTrack) miniTrack.dataset.dayIds = '';

  if (appStore.appLock?.enabled && !appStore.isAppUnlocked && appStore.activeTab !== 'dashboard') {
    plannerHooks.setActiveTab('dashboard', { force: true, preserveScroll: true });
  }

  plannerHooks.syncBudgetFromSources({ silent: true });
  plannerHooks.updateBackdropForDay(appStore.state.days[0]);
  plannerHooks.renderAll();
  plannerHooks.syncLiveWeatherForActiveDay();
  plannerHooks.prefetchAllDaysWeather();
  plannerHooks.prefetchAllCardPhotos();
  plannerHooks.refreshExchangeRates();
  refreshTripTravelRoutes();

  if (!appStore.appLock?.enabled || appStore.isAppUnlocked) {
    scheduleCloudSave();
  } else {
    emitStateToNestKnotParent();
  }

  plannerHooks.checkAndCelebrateVacation({ resetTripGuard: true });
  if (!silent) showToast(`Switched to "${appStore.state.meta.title}"`);
}

/**
 * ============================================================================
 * PER-HOUSEHOLD FIREBASE CLOUD SYNC + LEGACY IMPORT & JSON BACKUP ENGINE
 * ============================================================================
 */
const MY_FIREBASE_CONFIG = {
  apiKey: "AIzaSyD64AftmnfEjMWT2DgnzXGHZub_LIndU5I",
  authDomain: "trip-planner-c0b1f.firebaseapp.com",
  projectId: "trip-planner-c0b1f",
  storageBucket: "trip-planner-c0b1f.firebasestorage.app",
  messagingSenderId: "216295891879",
  appId: "1:216295891879:web:8e4adce086412ced22cc82",
  measurementId: "G-HC5QPCQB63"
};
const DEFAULT_LEGACY_SYNC_ID = "my-trip-planner";
const BASE_LOCAL_BACKUP_KEY = "tripos_local_backup_v1";
const BASE_LOCAL_HISTORY_KEY = "tripos_local_history_v1";

function sanitizeSyncSegment(raw) {
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
}

function readInitialHouseholdParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    return sanitizeSyncSegment(params.get('hh') || params.get('household') || '');
  } catch (err) {
    return '';
  }
}

let activeHouseholdId = readInitialHouseholdParam();
let activeTripSyncId = activeHouseholdId ? `hh-${activeHouseholdId}` : DEFAULT_LEGACY_SYNC_ID;
let activeLocalBackupKey = activeHouseholdId
  ? `${BASE_LOCAL_BACKUP_KEY}_${activeTripSyncId}`
  : BASE_LOCAL_BACKUP_KEY;
let activeLocalHistoryKey = activeHouseholdId
  ? `${BASE_LOCAL_HISTORY_KEY}_${activeTripSyncId}`
  : BASE_LOCAL_HISTORY_KEY;

let db = null;
let cloudDocRef = null;
let cloudBackupDocRef = null;
let activeSnapshotUnsub = null;
let saveDebounceTimer = null;
let isApplyingRemote = false;

let cloudSyncState = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
let isBootDefaultState = true;
let lastSyncedCloudPayload = '';
let lastRemoteUpdatedAt = 0;

function ensureFirestoreDb() {
  if (db) return db;
  const existingApps = getApps();
  const app = existingApps.length > 0 ? existingApps[0] : initializeApp(MY_FIREBASE_CONFIG);
  db = getFirestore(app);
  return db;
}

export function getCloudSyncMeta() {
  return {
    householdId: activeHouseholdId,
    syncId: activeTripSyncId,
    isHouseholdScoped: Boolean(activeHouseholdId),
    legacyDefaultId: DEFAULT_LEGACY_SYNC_ID
  };
}

function isPristineDefaultPayload(payloadStr) {
  try {
    const parsed = typeof payloadStr === 'string' ? JSON.parse(payloadStr) : payloadStr;
    if (!parsed || !Array.isArray(parsed.trips) || parsed.trips.length !== 1) return false;
    if (parsed.appLock?.enabled) return false;
    const t = parsed.trips[0];
    if (t?.id !== 'trip-thanksgiving-default') return false;
    if (t?.stage && t.stage !== 'active') return false;
    if (t?.meta?.title !== 'Welcome to your Thanksgiving Getaway') return false;
    if ((t?.customCategories || []).length > 0) return false;
    if (String(t?.notes || '').trim() || String(t?.notesHtml || '').trim()) return false;
    if (
      t?.budget?.tripCurrency ||
      (Array.isArray(t?.budget?.tripCurrencies) && t.budget.tripCurrencies.length > 0) ||
      (t?.budget?.homeCurrency && t.budget.homeCurrency !== 'USD') ||
      (Array.isArray(t?.budget?.customCurrencies) && t.budget.customCurrencies.length > 0) ||
      (t?.budget?.manualRates && Object.keys(t.budget.manualRates).length > 0)
    ) return false;
    const defaultNames = new Set(['Traveler 1', 'Traveler 2', 'Baby']);
    const anyCustomTraveler = (t?.budget?.travelers || []).some(
      (trv) =>
        !defaultNames.has(trv?.name) ||
        trv?.address ||
        (trv?.estShare !== null && trv?.estShare !== undefined && trv?.estShare !== '') ||
        trv?.dietary ||
        trv?.loyalty ||
        trv?.notes ||
        trv?.docReady
    );
    if (anyCustomTraveler) return false;
    if (!Array.isArray(t?.checklists) || t.checklists.length !== 2) return false;
    const anyChecklistEdited = (t?.checklists || []).some((g) =>
      (g?.items || []).some((i) => i.done || i.priority || Number(i.qty) > 1 || Boolean(i.travelerId))
    );
    if (anyChecklistEdited) return false;
    const anyFinalBudget = (t?.budget?.items || []).some(
      (i) =>
        (i?.final !== null && i?.final !== undefined && i?.final !== '') ||
        (Array.isArray(i?.finalEntries) && i.finalEntries.length > 0) ||
        (i?.currency && i.currency !== 'USD')
    );
    if (anyFinalBudget) return false;
    const anyConfirmedOrCodeOrCost = (t?.reservations || []).some(
      (r) => r?.status !== 'pending' || String(r?.confirmationNumber || '').trim() !== '' || r?.syncToBudget || Number(r?.estimatedCost) > 0 || Number(r?.finalCost) > 0
    );
    if (anyConfirmedOrCodeOrCost) return false;
    const anyEventCost = (t?.days || []).some(
      (d) => (d?.events || []).some((ev) => ev?.syncToBudget || Number(ev?.estimatedCost) > 0 || Number(ev?.finalCost) > 0)
    );
    if (anyEventCost) return false;
    return true;
  } catch (err) {
    return false;
  }
}

function saveLocalBackup(payloadStr) {
  if (!payloadStr || typeof payloadStr !== 'string') return;
  try {
    window.localStorage?.setItem(activeLocalBackupKey, JSON.stringify({
      payload: payloadStr,
      savedAt: Date.now()
    }));

    const rawHist = window.localStorage?.getItem(activeLocalHistoryKey);
    const history = rawHist ? JSON.parse(rawHist) : [];
    const safeHist = Array.isArray(history) ? history : [];
    const lastEntry = safeHist[safeHist.length - 1];
    if (!lastEntry || lastEntry.payload !== payloadStr) {
      safeHist.push({ payload: payloadStr, savedAt: Date.now() });
      window.localStorage?.setItem(activeLocalHistoryKey, JSON.stringify(safeHist.slice(-5)));
    }
  } catch (err) {
    // Ignore storage quota / sandboxed iframe restrictions
  }
}

function loadLocalBackup() {
  try {
    const raw = window.localStorage?.getItem(activeLocalBackupKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.payload === 'string' && parsed.payload.length > 20) {
      return parsed;
    }
  } catch (err) {
    // Ignore read errors
  }
  return null;
}

function refreshUiAfterHydration({ celebrate = false } = {}) {
  try {
    const track = document.getElementById('carouselTrack');
    if (track) track.dataset.dayIds = '';
    const miniTrack = document.getElementById('dashMiniCarouselTrack');
    if (miniTrack) miniTrack.dataset.dayIds = '';

    if (appStore.appLock?.enabled && !appStore.isAppUnlocked && appStore.activeTab !== 'dashboard') {
      plannerHooks.setActiveTab('dashboard', { force: true, preserveScroll: true });
    }
    plannerHooks.updateLockUiIndicators();

    plannerHooks.syncBudgetFromSources({ silent: true });
    plannerHooks.renderAll();
    if (appStore.state.days[appStore.activeCarouselIndex]) {
      plannerHooks.updateBackdropForDay(appStore.state.days[appStore.activeCarouselIndex]);
    }
    plannerHooks.syncLiveWeatherForActiveDay();
    plannerHooks.prefetchAllDaysWeather();
    plannerHooks.prefetchAllCardPhotos();
    plannerHooks.refreshExchangeRates();
    refreshTripTravelRoutes();
    emitStateToNestKnotParent();
    if (celebrate) plannerHooks.checkAndCelebrateVacation();
  } catch (uiErr) {
    console.warn('UI refresh after cloud hydration encountered an error:', uiErr);
  }
}

export function updateSyncStatus(text, tone = 'info') {
  const wrap = document.getElementById('syncStatusText');
  if (!wrap) return;
  const dotColor = tone === 'saved'
    ? 'bg-emerald-400'
    : tone === 'saving'
      ? 'bg-amber-300 animate-pulse'
      : tone === 'error'
        ? 'bg-rose-400'
        : 'bg-sky-400 animate-pulse';
  const textColor = tone === 'saved'
    ? 'text-emerald-300/90'
    : tone === 'saving'
      ? 'text-amber-200/90'
      : tone === 'error'
        ? 'text-rose-300/90'
        : 'text-sky-300/80';
  wrap.className = `inline-flex items-center gap-1.5 ${textColor}`;
  wrap.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dotColor}"></span><span>${esc(text)}</span>`;
}

export function serializeStateForCloud() {
  const cleanTrips = appStore.trips.map((trip) => ({
    id: trip.id,
    stage: normalizeTripStage(trip.stage),
    createdAt: trip.createdAt || Date.now(),
    customCategories: Array.isArray(trip.customCategories) ? trip.customCategories : [],
    meta: trip.meta,
    days: (trip.days || []).map((d) => {
      const copy = { ...d };
      delete copy.resolvedCardPhoto;
      delete copy.resolvedBgPhoto;
      return copy;
    }),
    checklists: trip.checklists,
    budget: trip.budget,
    reservations: Array.isArray(trip.reservations)
      ? trip.reservations.map((r) => plannerHooks.normalizeReservationItem(r))
      : [],
    notes: typeof trip.notes === 'string' ? trip.notes : '',
    notesHtml: typeof trip.notesHtml === 'string' ? trip.notesHtml : ''
  }));
  return JSON.stringify({
    version: 9,
    activeTripId: appStore.activeTripId,
    appLock: plannerHooks.normalizeAppLock(appStore.appLock),
    trips: cleanTrips
  });
}

export async function persistStateNow() {
  if (isApplyingRemote) return;

  if (!db || !cloudDocRef || cloudSyncState !== 'ready') {
    if (cloudSyncState === 'loading') {
      updateSyncStatus('Waiting for cloud load...', 'info');
    } else if (cloudSyncState === 'error') {
      updateSyncStatus('Cloud paused · Saved locally', 'error');
      if (!isBootDefaultState) {
        const localStr = serializeStateForCloud();
        saveLocalBackup(localStr);
        emitStateToNestKnotParent(localStr);
      }
    }
    return;
  }

  const nextPayload = serializeStateForCloud();

  if (nextPayload === lastSyncedCloudPayload) {
    updateSyncStatus(activeHouseholdId ? 'Family cloud synced' : 'Cloud synced', 'saved');
    return;
  }

  if (
    isBootDefaultState &&
    lastSyncedCloudPayload &&
    !isPristineDefaultPayload(lastSyncedCloudPayload) &&
    isPristineDefaultPayload(nextPayload)
  ) {
    console.warn('Blocked accidental overwrite of saved cloud trips with boot default state.');
    updateSyncStatus('Protected saved trips', 'error');
    showToast('Blocked accidental default overwrite', 'error');
    return;
  }

  try {
    updateSyncStatus('Syncing cloud...', 'saving');
    const nowTs = Date.now();

    if (
      cloudBackupDocRef &&
      lastSyncedCloudPayload &&
      lastSyncedCloudPayload !== nextPayload &&
      !isPristineDefaultPayload(lastSyncedCloudPayload)
    ) {
      setDoc(cloudBackupDocRef, {
        payload: lastSyncedCloudPayload,
        backedUpAt: nowTs,
        sourceUpdatedAt: lastRemoteUpdatedAt || nowTs
      }).catch(() => {
        // Backup doc is best-effort; never block main save
      });
    }

    await setDoc(cloudDocRef, {
      payload: nextPayload,
      updatedAt: nowTs
    });

    lastSyncedCloudPayload = nextPayload;
    lastRemoteUpdatedAt = nowTs;
    saveLocalBackup(nextPayload);
    emitStateToNestKnotParent(nextPayload, { immediate: true });
    updateSyncStatus(activeHouseholdId ? 'Family cloud synced' : 'Cloud synced', 'saved');
  } catch (err) {
    saveLocalBackup(nextPayload);
    emitStateToNestKnotParent(nextPayload);
    updateSyncStatus('Sync failed · Saved locally', 'error');
  }
}

export function scheduleCloudSave() {
  if (isApplyingRemote) return;

  isBootDefaultState = false;

  const snapStr = serializeStateForCloud();
  if (cloudSyncState === 'ready') {
    saveLocalBackup(snapStr);
  }
  emitStateToNestKnotParent(snapStr);

  if (!db || !cloudDocRef || cloudSyncState !== 'ready') {
    if (cloudSyncState === 'loading') {
      updateSyncStatus('Loading cloud first...', 'info');
    } else if (cloudSyncState === 'error') {
      saveLocalBackup(snapStr);
      updateSyncStatus('Offline · Saved locally', 'error');
    }
    return;
  }

  updateSyncStatus('Saving...', 'saving');
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    persistStateNow();
  }, 350);
}

/**
 * Dynamically Switch Active NestKnot Family Household Without Reloading NestVaca
 */
export async function switchCloudHousehold(nextHouseholdId) {
  const cleanHh = sanitizeSyncSegment(nextHouseholdId);
  if (cleanHh === activeHouseholdId && cloudSyncState === 'ready') return;

  clearTimeout(saveDebounceTimer);
  if (typeof activeSnapshotUnsub === 'function') {
    try { activeSnapshotUnsub(); } catch (_) { /* ignore */ }
    activeSnapshotUnsub = null;
  }

  activeHouseholdId = cleanHh;
  activeTripSyncId = activeHouseholdId ? `hh-${activeHouseholdId}` : DEFAULT_LEGACY_SYNC_ID;
  activeLocalBackupKey = activeHouseholdId
    ? `${BASE_LOCAL_BACKUP_KEY}_${activeTripSyncId}`
    : BASE_LOCAL_BACKUP_KEY;
  activeLocalHistoryKey = activeHouseholdId
    ? `${BASE_LOCAL_HISTORY_KEY}_${activeTripSyncId}`
    : BASE_LOCAL_HISTORY_KEY;

  lastSyncedCloudPayload = '';
  lastRemoteUpdatedAt = 0;
  isBootDefaultState = true;
  cloudSyncState = 'idle';

  const freshTrip = createInitialState();
  appStore.trips = [freshTrip];
  appStore.activeTripId = freshTrip.id;
  appStore.state = freshTrip;
  appStore.appLock = null;
  appStore.isAppUnlocked = false;
  appStore.activeCarouselIndex = 0;
  appStore.activeWeatherData = null;
  appStore.expandedBudgetIds.clear();

  refreshUiAfterHydration({ celebrate: false });
  await initCloudSync();
}

function extractTripsFromParsedBackup(parsed) {
  if (!parsed || typeof parsed !== 'object') return [];
  if (Array.isArray(parsed.trips) && parsed.trips.length > 0) {
    return parsed.trips.map((t, idx) => normalizeTripObject(t, idx));
  }
  if (parsed.meta && Array.isArray(parsed.days)) {
    return [normalizeTripObject({ ...parsed, id: parsed.id || uid('trip') }, 0)];
  }
  return [];
}

async function applyImportedTrips(importedTrips, { mode = 'merge' } = {}) {
  if (!Array.isArray(importedTrips) || importedTrips.length === 0) {
    return { ok: false, error: 'No trips were found in that backup.' };
  }

  const currentIsPristine = isPristineDefaultPayload(serializeStateForCloud());

  if (mode === 'replace' || currentIsPristine) {
    appStore.trips = importedTrips;
    appStore.activeTripId = importedTrips[0].id;
  } else {
    const existingIds = new Set(appStore.trips.map((t) => t.id));
    const additions = importedTrips.map((trip) => {
      if (existingIds.has(trip.id)) {
        const clone = { ...trip, id: uid('trip') };
        existingIds.add(clone.id);
        return clone;
      }
      existingIds.add(trip.id);
      return trip;
    });
    appStore.trips = [...appStore.trips, ...additions];
    appStore.activeTripId = additions[0].id;
  }

  syncActiveTripRef();
  appStore.activeCarouselIndex = 0;
  isBootDefaultState = false;
  refreshUiAfterHydration({ celebrate: true });

  await persistStateNow();
  return { ok: true, count: importedTrips.length };
}

/**
 * Safely Copy Saved Trips from Legacy NestVaca Sync ID (e.g. "my-trip-planner")
 * Into the Current Family's Private NestVaca Cloud Document (Read-Only on Source)
 */
export async function importTripsFromCloudSyncId(sourceSyncId, { mode = 'merge' } = {}) {
  const cleanSource = sanitizeSyncSegment(sourceSyncId);
  if (!cleanSource) {
    return { ok: false, error: 'Please enter a valid Sync ID (for example: my-trip-planner).' };
  }
  if (cleanSource === activeTripSyncId) {
    return { ok: false, error: 'You are already viewing that Sync ID.' };
  }

  try {
    const firestore = ensureFirestoreDb();
    const sourceRef = doc(firestore, 'tripPlanner', cleanSource);
    const snap = await getDoc(sourceRef);
    if (!snap.exists() || !snap.data()?.payload) {
      return { ok: false, error: `No saved trips found under Sync ID "${cleanSource}".` };
    }

    let parsed = null;
    try {
      parsed = JSON.parse(snap.data().payload);
    } catch (parseErr) {
      return { ok: false, error: 'The source cloud data could not be read.' };
    }

    const importedTrips = extractTripsFromParsedBackup(parsed);
    return await applyImportedTrips(importedTrips, { mode });
  } catch (err) {
    return { ok: false, error: 'Could not reach Firebase right now. Please check your connection and try again.' };
  }
}

/**
 * Download a Clean Local JSON Backup of All Saved Trips for This Family
 */
export function exportTripsBackupJson() {
  try {
    const jsonStr = serializeStateForCloud();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `NestVaca-Backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Import Trips from a Downloaded NestVaca JSON Backup File
 */
export async function importTripsFromJsonText(jsonText, { mode = 'merge' } = {}) {
  try {
    const parsed = JSON.parse(String(jsonText || '').trim());
    const importedTrips = extractTripsFromParsedBackup(parsed);
    return await applyImportedTrips(importedTrips, { mode });
  } catch (err) {
    return { ok: false, error: 'Invalid backup file. Please choose a valid NestVaca .json backup.' };
  }
}

// Listen for household updates, family profiles, deep-links & action feedback from NestKnot
if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => {
    if (event.origin && event.origin !== 'null' && event.origin !== window.location.origin) {
      return;
    }
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'NESTKNOT_SET_HOUSEHOLD') {
      switchCloudHousehold(msg.householdId || '');
    } else if (msg.type === 'NESTKNOT_FAMILY_PROFILES') {
      appStore.nestknotProfiles = Array.isArray(msg.profiles) ? msg.profiles : [];
      if (appStore.activeTab === 'budget' && appStore.budgetActiveTab === 'travelers') {
        plannerHooks.renderBudget();
      }
    } else if (msg.type === 'NESTKNOT_DEEP_LINK') {
      const link = msg.deepLink || msg;
      if (cloudSyncState === 'loading' || !hasSignaledReadyToParent) {
        pendingNestKnotDeepLink = link;
      } else if (typeof plannerHooks.handleNestKnotDeepLink === 'function') {
        plannerHooks.handleNestKnotDeepLink(link);
      }
    } else if (msg.type === 'NESTKNOT_ACTION_RESULT') {
      if (msg.message) {
        showToast(msg.message, msg.ok === false ? 'error' : 'success');
      }
    }
  });
}

export async function initCloudSync() {
  const syncTargetId = activeTripSyncId;
  cloudSyncState = 'loading';
  updateSyncStatus(activeHouseholdId ? 'Connecting family trips...' : 'Connecting cloud...', 'info');

  if (typeof activeSnapshotUnsub === 'function') {
    try { activeSnapshotUnsub(); } catch (_) { /* ignore */ }
    activeSnapshotUnsub = null;
  }

  const localBackup = loadLocalBackup();
  if (localBackup?.payload && !isPristineDefaultPayload(localBackup.payload)) {
    try {
      const parsedLocal = JSON.parse(localBackup.payload);
      isApplyingRemote = true;
      if (applyParsedPayload(parsedLocal)) {
        isBootDefaultState = false;
      }
    } catch (err) {
      // Ignore corrupt local backup
    } finally {
      isApplyingRemote = false;
    }
    refreshUiAfterHydration({ celebrate: false });
  }

  try {
    const firestore = ensureFirestoreDb();
    cloudDocRef = doc(firestore, 'tripPlanner', syncTargetId);
    cloudBackupDocRef = doc(firestore, 'tripPlanner', `${syncTargetId}-backup`);

    const initialSnap = await getDoc(cloudDocRef);
    if (syncTargetId !== activeTripSyncId) return; // Household switched mid-load

    if (initialSnap.exists() && initialSnap.data()?.payload) {
      const remotePayload = initialSnap.data().payload;
      const remoteUpdatedAt = Number(initialSnap.data()?.updatedAt) || 0;

      let parsedRemote = null;
      try {
        parsedRemote = JSON.parse(remotePayload);
      } catch (parseErr) {
        cloudSyncState = 'error';
        updateSyncStatus('Cloud data unreadable · Saves paused', 'error');
        showToast('Cloud data could not be read — saving paused to protect your trips', 'error');
        return;
      }

      let applied = false;
      isApplyingRemote = true;
      try {
        applied = applyParsedPayload(parsedRemote);
      } finally {
        isApplyingRemote = false;
      }

      if (!applied) {
        cloudSyncState = 'error';
        updateSyncStatus('Invalid cloud format · Saves paused', 'error');
        return;
      }

      lastSyncedCloudPayload = remotePayload;
      lastRemoteUpdatedAt = remoteUpdatedAt;
      isBootDefaultState = isPristineDefaultPayload(remotePayload);
      saveLocalBackup(remotePayload);
      cloudSyncState = 'ready';
      updateSyncStatus(activeHouseholdId ? 'Family cloud synced' : 'Cloud synced', 'saved');
      refreshUiAfterHydration({ celebrate: true });
      flushPendingNestKnotDeepLink();
    } else {
      cloudSyncState = 'ready';
      updateSyncStatus(
        localBackup
          ? 'Loaded local backup'
          : (activeHouseholdId ? 'Family trips ready' : 'Cloud ready'),
        'saved'
      );
      emitStateToNestKnotParent(null, { immediate: true });
      flushPendingNestKnotDeepLink();
    }

    activeSnapshotUnsub = onSnapshot(
      cloudDocRef,
      (snap) => {
        if (syncTargetId !== activeTripSyncId) return;
        if (snap.metadata?.hasPendingWrites) return;
        if (!snap.exists() || !snap.data()?.payload) return;

        const incomingPayload = snap.data().payload;
        const incomingUpdatedAt = Number(snap.data()?.updatedAt) || 0;

        if (incomingPayload === lastSyncedCloudPayload || incomingPayload === serializeStateForCloud()) {
          lastSyncedCloudPayload = incomingPayload;
          if (incomingUpdatedAt) lastRemoteUpdatedAt = incomingUpdatedAt;
          updateSyncStatus(activeHouseholdId ? 'Family cloud synced' : 'Cloud synced', 'saved');
          return;
        }

        if (incomingUpdatedAt && lastRemoteUpdatedAt && incomingUpdatedAt < lastRemoteUpdatedAt) {
          return;
        }

        let parsed = null;
        try {
          parsed = JSON.parse(incomingPayload);
        } catch (parseErr) {
          return;
        }

        let applied = false;
        isApplyingRemote = true;
        try {
          applied = applyParsedPayload(parsed);
        } finally {
          isApplyingRemote = false;
        }

        if (applied) {
          lastSyncedCloudPayload = incomingPayload;
          lastRemoteUpdatedAt = incomingUpdatedAt || Date.now();
          isBootDefaultState = isPristineDefaultPayload(incomingPayload);
          saveLocalBackup(incomingPayload);
          refreshUiAfterHydration({ celebrate: true });
        }
        updateSyncStatus(activeHouseholdId ? 'Family cloud synced' : 'Cloud synced', 'saved');
      },
      () => {
        if (syncTargetId !== activeTripSyncId) return;
        cloudSyncState = 'error';
        updateSyncStatus('Cloud disconnected · Saves paused', 'error');
      }
    );
  } catch (err) {
    if (syncTargetId !== activeTripSyncId) return;
    cloudSyncState = 'error';
    updateSyncStatus('Firebase offline · Local only', 'error');
    flushPendingNestKnotDeepLink();
  }
}

/**
 * Render Static UI Icons, Live Animated Clock & Hero Header
 */
export function renderStaticIcons() {
  const setHtml = (id, html) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };
  setHtml('appLockIcon', ICONS.unlock);
  setHtml('editHeroInlineBtn', ICONS.edit);
  setHtml('addDayIcon', ICONS.plus);
  setHtml('addNewTripIcon', ICONS.newTrip);
  setHtml('switchTripsIcon', ICONS.trips);
  setHtml('savePdfIcon', ICONS.download);
  setHtml('prevIcon', ICONS.chevronLeft);
  setHtml('nextIcon', ICONS.chevronRight);
  setHtml('copyNotesIcon', ICONS.copy);
  setHtml('bookiHeaderIcon', ICONS.booki);
  setHtml('toggleBookiIcon', appStore.bookiPanelExpanded ? ICONS.eyeOff : ICONS.eye);
  setHtml('toggleNotesChevron', ICONS.chevronDown);
  setHtml('addReservationIcon', ICONS.plus);
  setHtml('rteHighlightIcon', ICONS.highlighter);
  setHtml('rteBulletIcon', ICONS.listBullet);
  setHtml('rteNumberIcon', ICONS.listNumber);
  setHtml('rteChecklistIcon', ICONS.checklist);
  setHtml('rteClearIcon', ICONS.clearFormat);
  setHtml('modalCloseBtn', ICONS.close);
  setHtml('toggleWeatherChevron', ICONS.chevronDown);
  setHtml('manageCategoriesIcon', ICONS.palette);
  setHtml('budgetHeaderIcon', ICONS.wallet);
  setHtml('budgetCategoriesIcon', ICONS.palette);
  setHtml('budgetAddTravelerIcon', ICONS.userPlus);
  setHtml('budgetAddCostIcon', ICONS.plus);
  setHtml('checklistHeaderIcon', ICONS.checklistMascot);
  setHtml('toggleChecklistIcon', appStore.checklistPanelExpanded ? ICONS.eyeOff : ICONS.eye);
  setHtml('openChecklistTemplatesIcon', ICONS.template);
  setHtml('addChecklistCategoryIcon', ICONS.plus);

  plannerHooks.updateLockUiIndicators();
}

export function updateClock() {
  const now = new Date();
  let h = now.getHours();
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');

  const hrsEl = document.getElementById('clockHours');
  const minEl = document.getElementById('clockMinutes');
  const perEl = document.getElementById('clockPeriod');
  const secEl = document.getElementById('clockSeconds');

  if (hrsEl) hrsEl.textContent = String(h);
  if (minEl) minEl.textContent = m;
  if (perEl) perEl.textContent = period;

  if (secEl && secEl.textContent !== s) {
    secEl.textContent = s;
    secEl.classList.remove('animate-tickPop');
    void secEl.offsetWidth;
    secEl.classList.add('animate-tickPop');
  }
}

export function renderHero() {
  const titleText = String(appStore.state.meta.title || '');
  const subText = String(appStore.state.meta.subtitle || '');

  const titleEl = document.getElementById('heroTitle');
  const subEl = document.getElementById('heroSubtitle');
  if (titleEl && titleEl.dataset.tickerText !== titleText) {
    titleEl.textContent = titleText;
    titleEl.dataset.tickerDirty = '1';
  }
  if (subEl && subEl.dataset.tickerText !== subText) {
    subEl.textContent = subText;
    subEl.dataset.tickerDirty = '1';
  }

  const stageKey = normalizeTripStage(appStore.state.stage);
  const stageBadgeWrap = document.getElementById('dashHeroStageBadge');
  if (stageBadgeWrap && stageBadgeWrap.dataset.stage !== stageKey) {
    stageBadgeWrap.dataset.stage = stageKey;
    stageBadgeWrap.innerHTML = renderTripStageBadgeHtml(stageKey, { size: 'sm' });
  }

  const countBadge = document.getElementById('tripsCountBadge');
  if (countBadge) countBadge.textContent = String(appStore.trips.length);

  const { percent } = plannerHooks.getReadinessStats();
  const pctEl = document.getElementById('heroProgressPct');
  const ring = document.getElementById('heroProgressRing');
  if (pctEl) pctEl.textContent = `${percent}%`;
  if (ring) {
    const circumference = 100.53;
    ring.style.strokeDashoffset = String(circumference - (percent / 100) * circumference);
  }

  scheduleDashboardRefresh();
}
