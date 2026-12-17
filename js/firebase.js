// ============================================================================
// NestKnot — Firebase Initialization, Offline IndexedDB Sync & Path Helpers
// ============================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
    getFirestore,
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp,
    arrayUnion,
    arrayRemove,
    deleteField,
    Timestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Existing Firebase Project Configuration (preserved)
const firebaseConfig = {
    apiKey: "AIzaSyAdVV6m_OlSaXYwO7TH8EJANSJfTBhUtD0",
    authDomain: "preggyjourney-505cc.firebaseapp.com",
    projectId: "preggyjourney-505cc",
    storageBucket: "preggyjourney-505cc.firebasestorage.app",
    messagingSenderId: "829747410747",
    appId: "1:829747410747:web:518afe3974d7770b76291e",
    measurementId: "G-BSKWNQ5Q7Q"
};

let configError = false;
let offlineCacheEnabled = false;
let app = null;
let auth = null;
let db = null;

if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.projectId) {
    console.error("NestKnot Error: Firebase configuration is missing or incomplete.");
    configError = true;
} else {
    try {
        app = initializeApp(firebaseConfig);
        auth = getAuth(app);

        // Enable multi-tab persistent IndexedDB offline cache with safe fallback
        // (falls back to memory cache automatically in strict Private/Incognito windows)
        try {
            db = initializeFirestore(app, {
                localCache: persistentLocalCache({
                    tabManager: persistentMultipleTabManager()
                })
            });
            offlineCacheEnabled = true;
        } catch (cacheErr) {
            console.warn("NestKnot: Persistent IndexedDB unavailable, falling back to memory cache.", cacheErr);
            db = getFirestore(app);
            offlineCacheEnabled = false;
        }
    } catch (err) {
        console.error("NestKnot Error: Failed to initialize Firebase:", err);
        configError = true;
    }
}

// ============================================================================
// FIRESTORE PATH HELPERS (100% Aligned with firestore.rules)
// ============================================================================

/**
 * Reference to a user's root profile/preferences document: users/{uid}
 */
export function userDocRef(uid) {
    return doc(db, "users", uid);
}

/**
 * Reference to a strictly private user collection: users/{uid}/private/vault/{moduleName}
 * (Matched by `match /private/{document=**}` in firestore.rules)
 */
export function privateCol(uid, moduleName) {
    return collection(db, "users", uid, "private", "vault", moduleName);
}

/**
 * Reference to a specific private document: users/{uid}/private/vault/{moduleName}/{docId}
 */
export function privateDocRef(uid, moduleName, docId) {
    return doc(db, "users", uid, "private", "vault", moduleName, docId);
}

/**
 * Reference to a household root document: households/{householdId}
 */
export function householdRootRef(householdId) {
    return doc(db, "households", householdId);
}

/**
 * Reference to a household subcollection: households/{householdId}/{subcollection}
 * Allowed subcollections:
 * profiles, healthLogs, finance, notes, schoolWork, rules, tasks, reminders,
 * mealPlans, recipes, pantry, groceries, home, goals, habits, timeline, inbox, extras
 */
export function householdCol(householdId, subcollection) {
    return collection(db, "households", householdId, subcollection);
}

/**
 * Reference to a specific document in a household subcollection:
 * households/{householdId}/{subcollection}/{docId}
 */
export function householdDocRef(householdId, subcollection, docId) {
    return doc(db, "households", householdId, subcollection, docId);
}

/**
 * Reference to an invite lookup document: householdInvites/{inviteCode}
 */
export function inviteDocRef(inviteCode) {
    return doc(db, "householdInvites", inviteCode.toUpperCase());
}

/**
 * Generates a secure-looking 8-character uppercase household invite code.
 */
export function generateInviteCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Excludes ambiguous O/0/I/1
    let code = "";
    for (let i = 0; i < 8; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

export {
    app,
    auth,
    db,
    configError,
    offlineCacheEnabled,
    // Re-exported Firestore utilities for consistent SDK version across all modules
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp,
    arrayUnion,
    arrayRemove,
    deleteField,
    Timestamp
};
