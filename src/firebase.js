// src/firebase.js
// Firebase initialization — the browser talks to Firebase Auth, Firestore, and
// Cloud Storage directly; security rules (firestore.rules / storage.rules)
// enforce per-user access. There is no application server.
import { isGuest } from './guest.js'
import { initializeApp } from 'firebase/app'
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    setPersistence,
    browserLocalPersistence,
    onAuthStateChanged,
} from 'firebase/auth'
import { getStorage } from 'firebase/storage'

// Public Firebase web config (safe to ship — these identify the project, they're
// not secrets). Values come from the thoughts-vault project.
const firebaseConfig = {
    apiKey: 'AIzaSyAfIJV5TjJeqL1fsRFKFaYrbGIWYFf10W0',
    authDomain: 'thoughts-vault.firebaseapp.com',
    projectId: 'thoughts-vault',
    storageBucket: 'thoughts-vault.firebasestorage.app',
    appId: '1:696878888880:web:ae71a20a2da5904c5e4875',
}

const app = isGuest ? null : initializeApp(firebaseConfig)

export const fbAuth = app && getAuth(app)
export const storage = app && getStorage(app)
// Limit SDK retries at their source. Racing a write against a timer would
// release the path lock while the SDK was still uploading an older body.
if (storage) {
    storage.maxUploadRetryTime = 20000
    storage.maxOperationRetryTime = 15000
}
// Firestore is deliberately not initialised: nothing in the app reads or writes
// it, and importing it dragged 453KB minified (134KB gzipped) of dead SDK into
// the entry chunk — 78% of the Firebase payload, downloaded before the first
// vault request could even start.

// Keep the Firebase session in localStorage so it survives reloads.
if (fbAuth) setPersistence(fbAuth, browserLocalPersistence).catch(() => {})

// Resolves once the SDK finishes restoring any persisted session — with the
// signed-in user, or null if there isn't one. Await this before assuming the
// user is signed out: restoration is asynchronous on page load.
export const authReady = isGuest ? Promise.resolve(null) : new Promise(resolve => {
    const unsubscribe = onAuthStateChanged(fbAuth, user => {
        unsubscribe()
        resolve(user)
    })
})

const googleProvider = new GoogleAuthProvider()

export async function signInWithGoogle() {
    const result = await signInWithPopup(fbAuth, googleProvider)
    return result.user
}
