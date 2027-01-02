// ============================================================================
// NestKnot ↔ NestVaca Live Bridge (Self-Contained, Zero Circular Imports)
// Read-Only Secondary Firebase Listener + Local Backup + Normalization Helpers
// Feeds Dashboard, Calendar, My Day, Notifications, Search & Family Import
// ============================================================================

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getFirestore, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const NESTVACA_APP_NAME = "nestvaca-bridge";

const NESTVACA_FIREBASE_CONFIG = {
    apiKey: "AIzaSyD64AftmnfEjMWT2DgnzXGHZub_LIndU5I",
    authDomain: "trip-planner-c0b1f.firebaseapp.com",
    projectId: "trip-planner-c0b1f",
    storageBucket: "trip-planner-c0b1f.firebasestorage.app",
    messagingSenderId: "216295891879",
    appId: "1:216295891879:web:8e4adce086412ced22cc82",
    measurementId: "G-HC5QPCQB63"
};

const BASE_LOCAL_BACKUP_KEY = "tripos_local_backup_v1";

export const NESTVACA_STAGE_META = {
    active:    { key: "active",    label: "Active",    icon: "🟢", color: "#10b981", pill: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400/40" },
    planning:  { key: "planning",  label: "Planning",  icon: "✨", color: "#8b5cf6", pill: "bg-violet-500/20 text-violet-700 dark:text-violet-300 border-violet-400/40" },
    upcoming:  { key: "upcoming",  label: "Upcoming",  icon: "✈️", color: "#0ea5e9", pill: "bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-400/40" },
    booked:    { key: "booked",    label: "Booked",    icon: "✅", color: "#f59e0b", pill: "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/40" },
    on_hold:   { key: "on_hold",   label: "On Hold",   icon: "⏸️", color: "#f97316", pill: "bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-400/40" },
    completed: { key: "completed", label: "Completed", icon: "⭐", color: "#10b981", pill: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400/40" },
    cancelled: { key: "cancelled", label: "Cancelled", icon: "✕",  color: "#f43f5e", pill: "bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400/40" },
    wishlist:  { key: "wishlist",  label: "Wishlist",  icon: "💖", color: "#ec4899", pill: "bg-pink-500/20 text-pink-700 dark:text-pink-300 border-pink-400/40" }
};

const SCENE_CARD_FALLBACKS = {
    lights:       "https://images.unsplash.com/photo-1543589077-47d81606c1bf?auto=format&fit=crop&w=1000&q=80",
    desert:       "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1000&q=80",
    tram:         "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=80",
    ps_tramway:   "https://images.unsplash.com/photo-1551524559-8af4e6624178?auto=format&fit=crop&w=1000&q=80",
    xmas_lights:  "https://images.unsplash.com/photo-1512389142860-9c449e58a543?auto=format&fit=crop&w=1000&q=80",
    xmas_village: "https://images.unsplash.com/photo-1544273677-c433136021d4?auto=format&fit=crop&w=1000&q=80",
    farm:         "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1000&q=80",
    beach:        "https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=1000&q=80",
    canyon:       "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1000&q=80",
    city:         "https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1000&q=80",
    lake:         "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1000&q=80",
    meadow:       "https://images.unsplash.com/photo-1472214103451-9374bd1c7985?auto=format&fit=crop&w=1000&q=80",
    autumn:       "https://images.unsplash.com/photo-1476820865390-c52aeebb9891?auto=format&fit=crop&w=1000&q=80"
};

const MONTH_LOOKUP = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
};

const FALLBACK_USD_RATES = {
    USD: 1, EUR: 0.92, GBP: 0.79, JPY: 152, CAD: 1.38, MXN: 19.5, AUD: 1.53,
    NZD: 1.66, CHF: 0.88, KRW: 1380, THB: 34.5, SGD: 1.34, HKD: 7.78,
    TWD: 32.1, CNY: 7.22, INR: 84.2, PHP: 58.0, VND: 25300, BRL: 5.7, AED: 3.67
};

let bridgeDb = null;
let bridgeUnsub = null;
let activeBridgeHouseholdId = "";
let activeOnUpdate = null;

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function sanitizeSegment(raw) {
    return String(raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
}

function getLocalTodayISO(baseDate = new Date()) {
    const d = new Date(baseDate);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

function daysBetweenISO(fromISO, toISO) {
    if (!fromISO || !toISO || fromISO.length < 10 || toISO.length < 10) return null;
    const a = new Date(`${fromISO.slice(0, 10)}T00:00:00`).getTime();
    const b = new Date(`${toISO.slice(0, 10)}T00:00:00`).getTime();
    if (Number.isNaN(a) || Number.isNaN(b)) return null;
    return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function parseLooseDateToken(rawText) {
    const text = String(rawText || "").trim();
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
        const month = MONTH_LOOKUP[monMatch[1].toLowerCase()];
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

function isValidIsoDate(iso) {
    const m = String(iso || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const da = Number(m[3]);
    const dt = new Date(y, mo - 1, da);
    return !Number.isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === da;
}

export function normalizeTripStageKey(raw) {
    const key = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (NESTVACA_STAGE_META[key]) return key;
    if (["complete", "done", "finished"].includes(key)) return "completed";
    if (["cancel", "canceled"].includes(key)) return "cancelled";
    if (["hold", "paused"].includes(key)) return "on_hold";
    if (["dream", "idea"].includes(key)) return "wishlist";
    return "active";
}

export function getNestVacaStageMeta(stageKey) {
    return NESTVACA_STAGE_META[normalizeTripStageKey(stageKey)] || NESTVACA_STAGE_META.active;
}

function resolveCoverPhotoForDay(day) {
    if (!day) return SCENE_CARD_FALLBACKS.desert;
    if (day.scene === "custom" && (day.customCardUrl || day.customBgUrl)) {
        return day.customCardUrl || day.customBgUrl;
    }
    if (day.resolvedCardPhoto) return day.resolvedCardPhoto;
    if (day.scene && SCENE_CARD_FALLBACKS[day.scene]) return SCENE_CARD_FALLBACKS[day.scene];
    const loc = String(day.location || "").toLowerCase();
    if (/beach|ocean|coast|malibu|san diego|hawaii|maui/.test(loc)) return SCENE_CARD_FALLBACKS.beach;
    if (/lake|tahoe|river/.test(loc)) return SCENE_CARD_FALLBACKS.lake;
    if (/canyon|sedona|utah|zion|grand/.test(loc)) return SCENE_CARD_FALLBACKS.canyon;
    if (/palm springs|tramway/.test(loc)) return SCENE_CARD_FALLBACKS.ps_tramway;
    if (/mountain|snow|aspen|mammoth|alpine/.test(loc)) return SCENE_CARD_FALLBACKS.tram;
    if (/city|tokyo|new york|angeles|francisco|paris|london/.test(loc)) return SCENE_CARD_FALLBACKS.city;
    return SCENE_CARD_FALLBACKS.lights;
}

function convertAmountApprox(amount, fromCur, toCur, budget) {
    const val = Number(amount) || 0;
    const from = String(fromCur || "USD").toUpperCase();
    const to = String(toCur || "USD").toUpperCase();
    if (val === 0 || from === to) return val;

    const manualRates = budget?.manualRates && typeof budget.manualRates === "object" ? budget.manualRates : {};
    if (Number(manualRates[from]) > 0) {
        return val / Number(manualRates[from]);
    }
    const fFrom = FALLBACK_USD_RATES[from] || 1;
    const fTo = FALLBACK_USD_RATES[to] || 1;
    return val * (fTo / fFrom);
}

function computeBudgetSummary(budget) {
    const homeCurrency = String(budget?.homeCurrency || "USD").toUpperCase();
    const items = Array.isArray(budget?.items) ? budget.items.filter((i) => !i?.isExcluded) : [];
    let estimatedTotal = 0;
    let finalTotal = 0;
    let hasAnyFinal = false;

    items.forEach((item) => {
        const cur = String(item.currency || homeCurrency).toUpperCase();
        estimatedTotal += convertAmountApprox(item.estimated, cur, homeCurrency, budget);

        const entries = Array.isArray(item.finalEntries) ? item.finalEntries : [];
        if (entries.length > 0) {
            hasAnyFinal = true;
            entries.forEach((e) => {
                finalTotal += convertAmountApprox(e.amount, e.currency || cur, homeCurrency, budget);
            });
        } else if (item.final !== null && item.final !== "" && item.final !== undefined && Number.isFinite(Number(item.final))) {
            hasAnyFinal = true;
            finalTotal += convertAmountApprox(item.final, cur, homeCurrency, budget);
        }
    });

    return {
        homeCurrency,
        estimatedTotal: Math.round(estimatedTotal * 100) / 100,
        finalTotal: Math.round(finalTotal * 100) / 100,
        hasAnyFinal
    };
}

function inferDayIsoDates(rawDays, rawReservations) {
    let baseYear = new Date().getFullYear();
    for (const d of rawDays) {
        if (isValidIsoDate(d?.isoDate)) {
            baseYear = Number(d.isoDate.slice(0, 4));
            break;
        }
        const tok = parseLooseDateToken(d?.shortDate) || parseLooseDateToken(d?.title);
        if (tok?.year) {
            baseYear = tok.year;
            break;
        }
    }
    if (Array.isArray(rawReservations)) {
        for (const r of rawReservations) {
            if (isValidIsoDate(r?.startDate)) {
                baseYear = Number(r.startDate.slice(0, 4));
                break;
            }
        }
    }

    let runningYear = baseYear;
    let prevMonth = null;
    let prevDay = null;

    return rawDays.map((d, idx) => {
        let isoDate = "";
        if (isValidIsoDate(d?.isoDate)) {
            isoDate = d.isoDate.trim();
            runningYear = Number(isoDate.slice(0, 4));
            prevMonth = Number(isoDate.slice(5, 7));
            prevDay = Number(isoDate.slice(8, 10));
        } else {
            const tok = parseLooseDateToken(d?.shortDate) || parseLooseDateToken(d?.title);
            if (tok) {
                let yr = tok.year;
                if (yr === null) {
                    if (prevMonth !== null && (tok.month < prevMonth || (tok.month === prevMonth && tok.day < prevDay))) {
                        runningYear += 1;
                    }
                    yr = runningYear;
                } else {
                    runningYear = yr;
                }
                const candidate = `${yr}-${String(tok.month).padStart(2, "0")}-${String(tok.day).padStart(2, "0")}`;
                if (isValidIsoDate(candidate)) {
                    isoDate = candidate;
                    prevMonth = tok.month;
                    prevDay = tok.day;
                }
            }
        }

        const events = Array.isArray(d?.events) ? d.events : [];
        return {
            id: d?.id || `day_${idx + 1}`,
            dayIndex: idx,
            dayNumber: idx + 1,
            isoDate,
            shortDay: String(d?.shortDay || `DAY ${idx + 1}`),
            shortDate: String(d?.shortDate || ""),
            title: String(d?.title || `Day ${idx + 1}`),
            subtitle: String(d?.subtitle || ""),
            location: String(d?.location || ""),
            temp: String(d?.temp || ""),
            tag: String(d?.tag || ""),
            scene: String(d?.scene || ""),
            coverPhoto: resolveCoverPhotoForDay(d),
            events: events.map((ev, eIdx) => ({
                id: ev?.id || `ev_${idx}_${eIdx}`,
                time: String(ev?.time || ""),
                startMinutes: Number.isFinite(Number(ev?.startMinutes)) ? Number(ev.startMinutes) : null,
                durationMinutes: Number.isFinite(Number(ev?.durationMinutes)) ? Number(ev.durationMinutes) : 60,
                isFixed: Boolean(ev?.isFixed),
                reservationMinutes: ev?.reservationMinutes !== null && ev?.reservationMinutes !== undefined ? Number(ev.reservationMinutes) : null,
                completed: Boolean(ev?.completed),
                category: String(ev?.category || "explore"),
                text: String(ev?.text || "Stop"),
                location: String(ev?.location || "")
            }))
        };
    });
}

// ============================================================================
// PUBLIC NORMALIZER (USED BY FIRESTORE LISTENER & IFRAME POSTMESSAGE)
// ============================================================================

export function normalizeNestVacaPayload(rawPayload) {
    let parsed = rawPayload;
    if (typeof rawPayload === "string") {
        try {
            parsed = JSON.parse(rawPayload);
        } catch (_) {
            return { trips: [], activeTripId: "", locked: false };
        }
    }
    if (!parsed || typeof parsed !== "object") {
        return { trips: [], activeTripId: "", locked: false };
    }

    const locked = Boolean(parsed.appLock?.enabled && parsed.appLock?.hash && parsed.appLock?.salt);
    const rawTrips = Array.isArray(parsed.trips)
        ? parsed.trips
        : (parsed.meta && Array.isArray(parsed.days) ? [parsed] : []);

    const trips = rawTrips.map((raw, tIdx) => {
        const stage = normalizeTripStageKey(raw?.stage);
        const reservations = Array.isArray(raw?.reservations) ? raw.reservations : [];
        const days = inferDayIsoDates(Array.isArray(raw?.days) ? raw.days : [], reservations);

        // Date span across days (fallback to reservation dates)
        const datedIsos = days.map((d) => d.isoDate).filter(Boolean).sort();
        if (datedIsos.length === 0) {
            reservations.forEach((r) => {
                if (r?.status === "cancelled") return;
                if (isValidIsoDate(r?.startDate)) datedIsos.push(r.startDate);
                if (isValidIsoDate(r?.endDate)) datedIsos.push(r.endDate);
            });
            datedIsos.sort();
        }
        const startDate = datedIsos[0] || "";
        const endDate = datedIsos[datedIsos.length - 1] || startDate;

        // Packing checklist stats
        let chkTotal = 0;
        let chkDone = 0;
        const priorityLeftItems = [];
        (Array.isArray(raw?.checklists) ? raw.checklists : []).forEach((grp) => {
            (Array.isArray(grp?.items) ? grp.items : []).forEach((it) => {
                chkTotal += 1;
                if (it?.done) {
                    chkDone += 1;
                } else if (it?.priority) {
                    priorityLeftItems.push({
                        id: it.id || "",
                        text: String(it.text || "Must-have item"),
                        groupTitle: String(grp?.title || "Checklist")
                    });
                }
            });
        });
        const readiness = {
            done: chkDone,
            total: chkTotal,
            percent: chkTotal > 0 ? Math.round((chkDone / chkTotal) * 100) : 0,
            priorityLeft: priorityLeftItems.length,
            priorityItems: priorityLeftItems
        };

        // Stops summary
        let stopsTotal = 0;
        let stopsDone = 0;
        days.forEach((d) => {
            stopsTotal += d.events.length;
            stopsDone += d.events.filter((e) => e.completed).length;
        });

        // Booki summary (non-cancelled)
        const activeRes = reservations.filter((r) => r && r.status !== "cancelled");
        const confirmedRes = activeRes.filter((r) => r.status === "confirmed");
        const pendingRes = activeRes.filter((r) => r.status !== "confirmed");

        const budgetSummary = computeBudgetSummary(raw?.budget);
        const firstLocation = days.find((d) => d.location)?.location || "";
        const destinations = Array.from(new Set(days.map((d) => d.location).filter(Boolean)));

        return {
            id: raw?.id || `trip_${tIdx + 1}`,
            title: String(raw?.meta?.title || "Untitled Trip"),
            subtitle: String(raw?.meta?.subtitle || ""),
            tripLength: String(raw?.meta?.tripLength || `${days.length} day${days.length === 1 ? "" : "s"}`),
            firstDeparture: String(raw?.meta?.firstDeparture || ""),
            hotelPlan: String(raw?.meta?.hotelPlan || ""),
            stage,
            stageMeta: getNestVacaStageMeta(stage),
            startDate,
            endDate,
            totalDays: Math.max(1, days.length),
            location: firstLocation,
            destinations,
            coverPhoto: resolveCoverPhotoForDay(days[0]),
            days,
            reservations: activeRes.map((r) => ({
                id: r.id || "",
                type: String(r.type || "stop"),
                status: String(r.status || "pending"),
                title: String(r.title || "Booking"),
                provider: String(r.provider || ""),
                location: String(r.location || ""),
                startDate: isValidIsoDate(r.startDate) ? r.startDate : "",
                startTime: String(r.startTime || ""),
                endDate: isValidIsoDate(r.endDate) ? r.endDate : "",
                endTime: String(r.endTime || ""),
                checkIn: String(r.checkIn || ""),
                checkOut: String(r.checkOut || ""),
                confirmationNumber: locked ? "" : String(r.confirmationNumber || ""),
                bookingUrl: String(r.bookingUrl || ""),
                notes: locked ? "" : String(r.notes || "")
            })),
            checklists: Array.isArray(raw?.checklists) ? raw.checklists : [],
            travelers: Array.isArray(raw?.budget?.travelers) ? raw.budget.travelers : [],
            readiness,
            stopsSummary: { total: stopsTotal, completed: stopsDone },
            bookingsSummary: {
                total: activeRes.length,
                confirmed: confirmedRes.length,
                pending: pendingRes.length,
                pendingList: pendingRes
            },
            budgetSummary,
            locked
        };
    });

    const activeTripId = trips.some((t) => t.id === parsed.activeTripId)
        ? parsed.activeTripId
        : (trips[0]?.id || "");

    return { trips, activeTripId, locked };
}

// ============================================================================
// QUERY HELPERS FOR DASHBOARD, CALENDAR, MY DAY, NOTIFICATIONS & SEARCH
// ============================================================================

export function parseTripEventTime24h(ev) {
    if (!ev) return { start: "", end: "" };
    const startMins = Number.isFinite(Number(ev.startMinutes)) ? Number(ev.startMinutes) : null;
    if (startMins === null) return { start: "", end: "" };
    const dur = Number.isFinite(Number(ev.durationMinutes)) && Number(ev.durationMinutes) > 0
        ? Number(ev.durationMinutes)
        : 0;
    const toHHMM = (mins) => {
        const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
        const h = Math.floor(clamped / 60);
        const m = clamped % 60;
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    };
    return {
        start: toHHMM(startMins),
        end: dur > 0 ? toHHMM(startMins + dur) : ""
    };
}

export function getActiveVacationForDate(trips = [], isoDate = getLocalTodayISO()) {
    const target = String(isoDate || getLocalTodayISO()).slice(0, 10);
    for (const trip of trips || []) {
        if (!trip || ["cancelled", "wishlist"].includes(trip.stage)) continue;
        const exactDay = (trip.days || []).find((d) => d.isoDate === target);
        if (exactDay) {
            return {
                trip,
                day: exactDay,
                dayIndex: exactDay.dayIndex,
                dayNumber: exactDay.dayNumber,
                totalDays: trip.totalDays
            };
        }
        if (trip.startDate && trip.endDate && target >= trip.startDate && target <= trip.endDate) {
            const offset = Math.max(0, daysBetweenISO(trip.startDate, target) || 0);
            const fallbackDay = trip.days[Math.min(offset, Math.max(0, trip.days.length - 1))] || null;
            return {
                trip,
                day: fallbackDay,
                dayIndex: fallbackDay ? fallbackDay.dayIndex : 0,
                dayNumber: offset + 1,
                totalDays: Math.max(trip.totalDays, (daysBetweenISO(trip.startDate, trip.endDate) || 0) + 1)
            };
        }
    }
    return null;
}

export function getUpcomingTrips(trips = [], todayISO = getLocalTodayISO()) {
    return (trips || [])
        .filter((t) => t && !["cancelled", "wishlist"].includes(t.stage))
        .map((t) => {
            const daysUntilStart = t.startDate ? daysBetweenISO(todayISO, t.startDate) : null;
            const daysUntilEnd = t.endDate ? daysBetweenISO(todayISO, t.endDate) : daysUntilStart;
            const isHappeningNow = daysUntilStart !== null && daysUntilEnd !== null && daysUntilStart <= 0 && daysUntilEnd >= 0;
            const isPast = daysUntilEnd !== null && daysUntilEnd < 0;
            return { ...t, daysUntilStart, daysUntilEnd, isHappeningNow, isPast };
        })
        .sort((a, b) => {
            if (a.isHappeningNow && !b.isHappeningNow) return -1;
            if (b.isHappeningNow && !a.isHappeningNow) return 1;
            if (!a.isPast && b.isPast) return -1;
            if (a.isPast && !b.isPast) return 1;
            if (a.daysUntilStart !== null && b.daysUntilStart !== null) {
                return a.daysUntilStart - b.daysUntilStart;
            }
            if (a.daysUntilStart !== null) return -1;
            if (b.daysUntilStart !== null) return 1;
            return 0;
        });
}

export function getTripDaysForISO(trips = [], isoDate = "") {
    if (!isoDate || isoDate.length < 10) return [];
    const target = isoDate.slice(0, 10);
    const matches = [];
    (trips || []).forEach((trip) => {
        if (!trip || ["cancelled", "wishlist"].includes(trip.stage)) return;
        (trip.days || []).forEach((day) => {
            if (day.isoDate === target) {
                matches.push({
                    trip,
                    day,
                    dayIndex: day.dayIndex,
                    dayNumber: day.dayNumber,
                    totalDays: trip.totalDays
                });
            }
        });
    });
    return matches;
}

export function getTripBookingsForISO(trips = [], isoDate = "") {
    if (!isoDate || isoDate.length < 10) return [];
    const target = isoDate.slice(0, 10);
    const matches = [];
    (trips || []).forEach((trip) => {
        if (!trip || ["cancelled", "wishlist"].includes(trip.stage)) return;
        (trip.reservations || []).forEach((res) => {
            if (res.startDate === target) {
                matches.push({ trip, booking: res });
            }
        });
    });
    return matches;
}

// ============================================================================
// FAMILY PROFILES → NESTVACA TRAVELERS MAPPER (PHASE 4)
// ============================================================================

function inferTravelerGroupFromProfile(profile) {
    const stages = Array.isArray(profile?.lifeStages) ? profile.lifeStages.map((s) => String(s).toLowerCase()) : [];
    if (stages.includes("baby") || stages.includes("infant") || stages.includes("toddler")) return "infant";
    if (stages.includes("child") || stages.includes("kid") || stages.includes("teen")) return "kid";

    if (profile?.dob && isValidIsoDate(profile.dob)) {
        const dobDate = new Date(`${profile.dob}T00:00:00`);
        const ageYears = (Date.now() - dobDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
        if (ageYears < 3) return "infant";
        if (ageYears < 18) return "kid";
    }
    return "adult";
}

export function buildNestVacaFamilyPayload(profiles = []) {
    return (profiles || [])
        .filter((p) => p && p.relationship !== "pet" && !(Array.isArray(p.lifeStages) && p.lifeStages.includes("pet")))
        .map((p) => {
            const group = inferTravelerGroupFromProfile(p);
            const allergies = Array.isArray(p.allergies) ? p.allergies.filter(Boolean) : [];
            const diets = Array.isArray(p.dietaryRestrictions) ? p.dietaryRestrictions.filter(Boolean) : [];
            const dietaryParts = [];
            if (allergies.length > 0) dietaryParts.push(`Allergies: ${allergies.join(", ")}`);
            if (diets.length > 0) dietaryParts.push(diets.join(", "));
            return {
                nestknotProfileId: p.id,
                name: String(p.name || "Family Member").trim(),
                group,
                dietary: dietaryParts.join(" • "),
                gearNeeds: group === "infant" ? "Car seat · Stroller" : "",
                notes: String(p.relationship || "").trim()
            };
        });
}

// ============================================================================
// LIVE FIRESTORE SUBSCRIPTION + LOCAL BACKUP BOOTSTRAP
// ============================================================================

function ensureBridgeFirestore() {
    if (bridgeDb) return bridgeDb;
    const existing = getApps().find((a) => a.name === NESTVACA_APP_NAME);
    const app = existing || initializeApp(NESTVACA_FIREBASE_CONFIG, NESTVACA_APP_NAME);
    bridgeDb = getFirestore(app);
    return bridgeDb;
}

function readLocalBackupForSyncId(syncId) {
    try {
        const key = syncId ? `${BASE_LOCAL_BACKUP_KEY}_${syncId}` : BASE_LOCAL_BACKUP_KEY;
        const raw = window.localStorage?.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed?.payload || null;
    } catch (_) {
        return null;
    }
}

export function startNestVacaBridge(householdId, onUpdate) {
    stopNestVacaBridge();
    activeOnUpdate = typeof onUpdate === "function" ? onUpdate : null;
    const cleanHh = sanitizeSegment(householdId);
    activeBridgeHouseholdId = cleanHh;

    if (!cleanHh) {
        activeOnUpdate?.({ trips: [], activeTripId: "", locked: false, updatedAt: 0 });
        return;
    }

    const syncId = `hh-${cleanHh}`;

    // 1. Instant local cache bootstrap (same-origin localStorage shared with NestVaca)
    const cachedPayload = readLocalBackupForSyncId(syncId);
    if (cachedPayload) {
        const normalized = normalizeNestVacaPayload(cachedPayload);
        activeOnUpdate?.({ ...normalized, updatedAt: Date.now() });
    }

    // 2. Live read-only Firestore listener on NestVaca's household doc
    try {
        const fs = ensureBridgeFirestore();
        const docRef = doc(fs, "tripPlanner", syncId);
        bridgeUnsub = onSnapshot(
            docRef,
            (snap) => {
                if (activeBridgeHouseholdId !== cleanHh) return;
                if (!snap.exists() || !snap.data()?.payload) {
                    if (!cachedPayload) {
                        activeOnUpdate?.({ trips: [], activeTripId: "", locked: false, updatedAt: 0 });
                    }
                    return;
                }
                const normalized = normalizeNestVacaPayload(snap.data().payload);
                activeOnUpdate?.({
                    ...normalized,
                    updatedAt: Number(snap.data()?.updatedAt) || Date.now()
                });
            },
            (err) => {
                console.warn("NestKnot ↔ NestVaca bridge listener paused:", err?.message || err);
            }
        );
    } catch (err) {
        console.warn("NestKnot ↔ NestVaca bridge unavailable:", err?.message || err);
    }
}

export function stopNestVacaBridge() {
    if (typeof bridgeUnsub === "function") {
        try { bridgeUnsub(); } catch (_) { /* ignore */ }
    }
    bridgeUnsub = null;
    activeBridgeHouseholdId = "";
    activeOnUpdate = null;
}

export function pushIframeSnapshotToBridge(rawPayload) {
    if (typeof activeOnUpdate !== "function") return null;
    const normalized = normalizeNestVacaPayload(rawPayload);
    activeOnUpdate({ ...normalized, updatedAt: Date.now() });
    return normalized;
}
