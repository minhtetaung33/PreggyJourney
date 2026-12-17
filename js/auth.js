// ============================================================================
// NestKnot — Authentication, Household Provisioning & Profile-Linked Roles
// ============================================================================

import {
    onAuthStateChanged,
    GoogleAuthProvider,
    signInWithPopup,
    linkWithPopup,
    signOut,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

import {
    auth,
    userDocRef,
    householdRootRef,
    householdCol,
    householdDocRef,
    inviteDocRef,
    generateInviteCode,
    getDoc,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    deleteField,
    serverTimestamp
} from "./firebase.js";

import {
    state,
    startHouseholdListeners,
    stopAllListeners,
    emitStateChange,
    getTodayISO
} from "./state.js";

import { getRecommendedModulesForStages } from "./data-catalog.js";

let lifecycleCallbacks = {
    onAuthenticated: null,
    onSignedOut: null,
    onNotify: null
};

function notify(message, type = "info") {
    if (typeof lifecycleCallbacks.onNotify === "function") {
        lifecycleCallbacks.onNotify(message, type);
    } else {
        console.log(`[Auth:${type}] ${message}`);
    }
}

// ============================================================================
// AUTH MODAL & VIEW SWITCH HELPERS
// ============================================================================

export function openAuthModal() {
    const modal = document.getElementById("auth-modal");
    if (!modal) return;
    modal.classList.remove("hidden");
    requestAnimationFrame(() => modal.classList.add("active"));
}

export function closeAuthModal() {
    const modal = document.getElementById("auth-modal");
    if (!modal) return;
    modal.classList.remove("active");
    setTimeout(() => modal.classList.add("hidden"), 250);
}

function showLandingHero() {
    const hero = document.getElementById("hero-section");
    const app = document.getElementById("main-app");
    if (hero) hero.classList.remove("hidden");
    if (app) app.classList.add("hidden");
}

function showMainWorkspace() {
    const hero = document.getElementById("hero-section");
    const app = document.getElementById("main-app");
    if (hero) hero.classList.add("hidden");
    if (app) app.classList.remove("hidden");
}

function updateTopbarUserBadge(user) {
    const fullNameEl = document.getElementById("user-menu-fullname");
    const roleEl = document.getElementById("user-menu-role");
    const upgradeBtn = document.getElementById("menu-upgrade-account-btn");

    const displayName = user.isAnonymous
        ? "Guest"
        : (user.displayName || user.email?.split("@")[0] || "Member");

    if (fullNameEl) fullNameEl.textContent = displayName;
    if (roleEl) {
        const roleLabel = (state.currentRole || "owner").replace(/^\w/, (c) => c.toUpperCase());
        roleEl.textContent = user.isAnonymous ? `${roleLabel} • Guest Session` : `${roleLabel} • Synced`;
    }
    if (upgradeBtn) {
        upgradeBtn.classList.toggle("hidden", !user.isAnonymous);
    }
}

// ============================================================================
// HOUSEHOLD PROVISIONING & SEEDING
// ============================================================================

async function ensureUserAndHousehold(user) {
    const uid = user.uid;
    const displayName = user.isAnonymous
        ? "Me (Guest)"
        : (user.displayName || user.email?.split("@")[0] || "Me");
    const firstName = user.isAnonymous ? "My" : `${displayName.split(" ")[0]}'s`;

    const uRef = userDocRef(uid);
    const uSnap = await getDoc(uRef);
    let householdId = uSnap.exists() ? uSnap.data()?.activeHouseholdId : null;

    // Verify existing household still exists and user is still a member
    if (householdId) {
        try {
            const hhSnap = await getDoc(householdRootRef(householdId));
            const roles = hhSnap.exists() ? hhSnap.data()?.memberRoles || {} : {};
            if (!hhSnap.exists() || !roles[uid]) {
                householdId = null;
            }
        } catch (err) {
            console.warn("Could not access previous household; provisioning fresh household.", err);
            householdId = null;
        }
    }

    // Create a fresh household + invite code + starter personal profile if needed
    if (!householdId) {
        householdId = `hh_${uid.slice(0, 10)}_${Date.now().toString(36)}`;
        const inviteCode = generateInviteCode();
        const householdName = `${firstName} Household`;

        // 1. Create household root document first (required before creating invite doc)
        await setDoc(householdRootRef(householdId), {
            name: householdName,
            ownerId: uid,
            inviteCode,
            memberRoles: { [uid]: "owner" },
            memberNames: { [uid]: displayName },
            memberPermissions: {},
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });

        // 2. Register invite code lookup document
        await setDoc(inviteDocRef(inviteCode), {
            householdId,
            createdBy: uid,
            createdAt: serverTimestamp()
        });

        // 3. Save user root document pointing to this household
        await setDoc(uRef, {
            displayName,
            email: user.email || "",
            isAnonymous: !!user.isAnonymous,
            activeHouseholdId: householdId,
            updatedAt: serverTimestamp()
        }, { merge: true });

        // 4. Create starter "Me" profile in the new household
        const starterStages = ["adult"];
        await addDoc(householdCol(householdId, "profiles"), {
            name: user.isAnonymous ? "Me" : displayName,
            relationship: "me",
            avatar: "chibi-dad",
            color: "#7c3aed",
            dob: "",
            gender: "",
            lifeStages: starterStages,
            enabledModules: getRecommendedModulesForStages(starterStages),
            allergies: [],
            dietaryRestrictions: [],
            foodPreferences: "",
            medicalNotes: "",
            medications: [],
            emergencyContact: "",
            schoolOrWork: "",
            notes: "",
            customFields: [],
            linkedUid: uid,
            visibility: "household",
            createdBy: uid,
            createdAt: serverTimestamp()
        });

        // 5. Add a first milestone to the Universal Life Timeline
        await addDoc(householdCol(householdId, "timeline"), {
            title: "Started Organizing Life with NestKnot",
            category: "memory",
            date: getTodayISO(),
            profileId: "all",
            description: "Created your personal and family life hub.",
            isPrivate: false,
            createdBy: uid,
            createdAt: serverTimestamp()
        });
    } else {
        // Keep basic user metadata fresh
        await setDoc(uRef, {
            displayName,
            email: user.email || "",
            isAnonymous: !!user.isAnonymous,
            updatedAt: serverTimestamp()
        }, { merge: true });
    }

    return householdId;
}

// ============================================================================
// AUTHENTICATION SETUP & ACTIONS
// ============================================================================

export function setupAuthentication(callbacks = {}) {
    lifecycleCallbacks = { ...lifecycleCallbacks, ...callbacks };

    // Wire up Hero & Auth Modal buttons
    document.getElementById("sign-up-btn")?.addEventListener("click", openAuthModal);
    document.getElementById("guest-continue-btn")?.addEventListener("click", signInAsGuest);
    document.getElementById("google-signin-btn")?.addEventListener("click", async () => {
        await signInWithGoogle();
        closeAuthModal();
    });
    document.getElementById("modal-guest-btn")?.addEventListener("click", async () => {
        await signInAsGuest();
        closeAuthModal();
    });
    document.getElementById("auth-modal-close-btn")?.addEventListener("click", closeAuthModal);
    document.getElementById("auth-modal")?.addEventListener("click", (e) => {
        if (e.target.id === "auth-modal") closeAuthModal();
    });
    document.getElementById("menu-upgrade-account-btn")?.addEventListener("click", upgradeGuestToGoogle);
    document.getElementById("sign-out-btn")?.addEventListener("click", doSignOut);

    // Observe Firebase Auth session
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            state.user = user;
            state.userId = user.uid;
            state.isAnonymous = !!user.isAnonymous;

            updateTopbarUserBadge(user);
            showMainWorkspace();

            try {
                const householdId = await ensureUserAndHousehold(user);
                startHouseholdListeners(user.uid, householdId);
                updateTopbarUserBadge(user);
                if (typeof lifecycleCallbacks.onAuthenticated === "function") {
                    lifecycleCallbacks.onAuthenticated(user, householdId);
                }
            } catch (err) {
                console.error("Error loading household after sign-in:", err);
                notify("Could not load your household data. Please refresh and try again.", "error");
            }
        } else {
            state.user = null;
            state.userId = null;
            state.isAnonymous = false;
            stopAllListeners();
            showLandingHero();
            if (typeof lifecycleCallbacks.onSignedOut === "function") {
                lifecycleCallbacks.onSignedOut();
            }
        }
    });
}

export async function signInWithGoogle() {
    const provider = new GoogleAuthProvider();
    try {
        await signInWithPopup(auth, provider);
        notify("Signed in with Google!", "success");
    } catch (error) {
        if (error.code !== "auth/popup-closed-by-user") {
            console.error("Google Sign-In Error:", error);
            notify("Google sign-in failed. Please allow popups and try again.", "error");
        }
    }
}

export async function signInAsGuest() {
    try {
        await signInAnonymously(auth);
        notify("Welcome! Exploring in Guest mode—you can link Google anytime.", "success");
    } catch (error) {
        console.error("Guest Sign-In Error:", error);
        notify("Could not start Guest session. Please try Google Sign-In.", "error");
    }
}

/**
 * Links an active Guest session to a Google account so all guest data is preserved.
 * Falls back to normal Google sign-in if that Google account already exists.
 */
export async function upgradeGuestToGoogle() {
    if (!auth.currentUser) return signInWithGoogle();
    const provider = new GoogleAuthProvider();
    try {
        await linkWithPopup(auth.currentUser, provider);
        notify("Guest account linked to Google! Your data is now backed up.", "success");
        updateTopbarUserBadge(auth.currentUser);
        emitStateChange("household");
    } catch (error) {
        if (error.code === "auth/credential-already-in-use") {
            notify("That Google account already exists—signing you in directly.", "info");
            await signInWithGoogle();
        } else if (error.code !== "auth/popup-closed-by-user") {
            console.error("Account link error:", error);
            notify("Could not link Google account right now.", "error");
        }
    }
}

export async function doSignOut() {
    try {
        await signOut(auth);
        notify("Signed out safely.", "info");
    } catch (error) {
        console.error("Sign Out Error:", error);
        notify("Error signing out.", "error");
    }
}

export function getCurrentUserId() {
    return state.userId;
}

// ============================================================================
// HOUSEHOLD SHARING, INVITE CODES, PROFILE ASSIGNMENT & ROLE MANAGEMENT
// ============================================================================

/**
 * Joins an existing household using an 8-character invite code.
 * Strictly follows `isJoiningWithValidInvite()` in firestore.rules.
 * By default (`createProfile = false`), skips creating a duplicate profile so the
 * household owner can assign the member to a Family Member profile they already created.
 */
export async function joinHouseholdByCode(rawCode, { createProfile = false } = {}) {
    const uid = state.userId;
    if (!uid) throw new Error("You must be signed in to join a household.");

    const code = (rawCode || "").trim().toUpperCase();
    if (code.length < 6) {
        throw new Error("Please enter a valid invite code.");
    }

    const inviteSnap = await getDoc(inviteDocRef(code));
    if (!inviteSnap.exists()) {
        throw new Error("Invite code not found. Double-check the code and try again.");
    }

    const targetHouseholdId = inviteSnap.data()?.householdId;
    if (!targetHouseholdId) {
        throw new Error("Invite record is invalid.");
    }

    if (targetHouseholdId === state.householdId) {
        throw new Error("You are already a member of this household.");
    }

    // Update ONLY the 3 fields permitted by `isJoiningWithValidInvite()` in firestore.rules
    await updateDoc(householdRootRef(targetHouseholdId), {
        [`memberRoles.${uid}`]: "member",
        lastInviteCodeUsed: code,
        updatedAt: serverTimestamp()
    });

    // Point user's root profile to the joined household
    await setDoc(userDocRef(uid), {
        activeHouseholdId: targetHouseholdId,
        updatedAt: serverTimestamp()
    }, { merge: true });

    // Optional: only create a new profile if the joining user explicitly requested one
    if (createProfile) {
        const displayName = state.user?.displayName || state.user?.email?.split("@")[0] || "Family Member";
        await addDoc(householdCol(targetHouseholdId, "profiles"), {
            name: displayName,
            relationship: "spouse",
            avatar: "chibi-mom",
            color: "#0ea5e9",
            lifeStages: ["adult"],
            enabledModules: getRecommendedModulesForStages(["adult"]),
            allergies: [],
            dietaryRestrictions: [],
            linkedUid: uid,
            visibility: "household",
            createdBy: uid,
            createdAt: serverTimestamp()
        });
    }

    // Switch live listeners to the joined household
    startHouseholdListeners(uid, targetHouseholdId);
    notify(
        createProfile
            ? "Joined household and created your profile!"
            : "Joined household! Ask the owner to link your profile in Family & Roles (or pick it in Switch Workspace).",
        "success"
    );
    return targetHouseholdId;
}

/**
 * Links an existing Family Member profile in `profiles` to a signed-in household member (`targetUid`).
 * Pass `profileId = ""` to unlink the member from any profile.
 */
export async function assignProfileToMember(targetUid, profileId, { silent = false } = {}) {
    if (!state.householdId || !targetUid) return;

    const cleanProfileId = String(profileId || "").trim();
    const ops = [];

    // 1. Unlink any other profile currently pointing to this user
    state.profiles.forEach((p) => {
        if (p.linkedUid === targetUid && p.id !== cleanProfileId) {
            ops.push(
                updateDoc(householdDocRef(state.householdId, "profiles", p.id), {
                    linkedUid: "",
                    updatedAt: serverTimestamp()
                })
            );
        }
    });

    // 2. Link the chosen profile and update the friendly name on the household doc
    let chosenProfile = null;
    if (cleanProfileId) {
        chosenProfile = state.profiles.find((p) => p.id === cleanProfileId) || null;
        if (chosenProfile) {
            ops.push(
                updateDoc(householdDocRef(state.householdId, "profiles", cleanProfileId), {
                    linkedUid: targetUid,
                    updatedAt: serverTimestamp()
                })
            );
            ops.push(
                updateDoc(householdRootRef(state.householdId), {
                    [`memberNames.${targetUid}`]: chosenProfile.name,
                    updatedAt: serverTimestamp()
                })
            );
        }
    }

    if (ops.length > 0) {
        await Promise.all(ops);
    }

    if (!silent) {
        notify(
            chosenProfile
                ? `Linked ${chosenProfile.name}'s profile to this account!`
                : "Unlinked profile from this account.",
            "success"
        );
    }
}

/**
 * Renames the active household (owner/parent only).
 */
export async function updateHouseholdName(newName) {
    const trimmed = (newName || "").trim();
    if (!trimmed || !state.householdId) return;
    await updateDoc(householdRootRef(state.householdId), {
        name: trimmed,
        updatedAt: serverTimestamp()
    });
    notify("Household name updated.", "success");
}

/**
 * Generates a brand-new invite code and invalidates the previous one (owner/parent only).
 */
export async function regenerateHouseholdInviteCode() {
    if (!state.householdId || !state.household) return null;
    const oldCode = state.household.inviteCode;
    const newCode = generateInviteCode();

    await setDoc(inviteDocRef(newCode), {
        householdId: state.householdId,
        createdBy: state.userId,
        createdAt: serverTimestamp()
    });

    await updateDoc(householdRootRef(state.householdId), {
        inviteCode: newCode,
        updatedAt: serverTimestamp()
    });

    if (oldCode && oldCode !== newCode) {
        try {
            await deleteDoc(inviteDocRef(oldCode));
        } catch (_) {
            // Safe to ignore if old code did not exist
        }
    }

    notify("Generated a new household invite code.", "success");
    return newCode;
}

/**
 * Updates a household member's role and per-module sharing permissions (owner/parent only).
 */
export async function updateMemberRoleAndPermissions(targetUid, newRole, modulePermissions = {}, { silent = false } = {}) {
    if (!state.householdId || !targetUid) return;
    const updates = {
        [`memberRoles.${targetUid}`]: newRole,
        [`memberPermissions.${targetUid}`]: modulePermissions,
        updatedAt: serverTimestamp()
    };
    await updateDoc(householdRootRef(state.householdId), updates);
    if (!silent) {
        notify("Member permissions saved.", "success");
    }
}

/**
 * Removes a non-owner member from the household (owner/parent only)
 * and unlinks any Family Member profile they were assigned to without deleting that profile.
 */
export async function removeMemberFromHousehold(targetUid) {
    if (!state.householdId || !targetUid) return;
    if (targetUid === state.household?.ownerId) {
        throw new Error("The household owner cannot be removed.");
    }

    const unlinkOps = state.profiles
        .filter((p) => p.linkedUid === targetUid)
        .map((p) =>
            updateDoc(householdDocRef(state.householdId, "profiles", p.id), {
                linkedUid: "",
                updatedAt: serverTimestamp()
            })
        );

    if (unlinkOps.length > 0) {
        await Promise.all(unlinkOps);
    }

    await updateDoc(householdRootRef(state.householdId), {
        [`memberRoles.${targetUid}`]: deleteField(),
        [`memberPermissions.${targetUid}`]: deleteField(),
        [`memberNames.${targetUid}`]: deleteField(),
        updatedAt: serverTimestamp()
    });
    notify("Member removed from household.", "info");
}
