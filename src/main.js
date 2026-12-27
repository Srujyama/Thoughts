import '@fontsource-variable/inter'
import './style.css'
import './workspace.css'
import './editions.css'
import { isGuest } from './guest.js'
import { AuthController } from './auth.js'
import { ThoughtCollector } from './app.js'
import { auth, setSessionExpiredHandler, setStorageFullHandler, enableMobileRefreshHandlers } from './api.js'

const appEl = document.querySelector('#app')
let activeApp = null
let activeAuth = null

function applySavedTheme() {
    const saved = localStorage.getItem('nc_theme') || 'system'
    if (saved === 'system') {
        const resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'black' : 'white'
        document.documentElement.setAttribute('data-theme', resolved)
    } else {
        const migrations = { light: 'white', dark: 'black', docs: 'white' }
        document.documentElement.setAttribute('data-theme', migrations[saved] || saved)
    }
}

function showAuthView() {
    if (activeApp) { activeApp.destroy(); activeApp = null }
    if (activeAuth) activeAuth.destroy()
    applySavedTheme()
    activeAuth = new AuthController(appEl, () => showAppView(), () => showDocs())
    activeAuth.render()
}

function showAppView() {
    if (activeAuth) { activeAuth.destroy(); activeAuth = null }
    if (activeApp) activeApp.destroy()
    // Re-check sync when the tab returns to the foreground or the network
    // comes back — background timers get suspended on mobile. (Auth token
    // refresh is handled inside the Firebase SDK.)
    enableMobileRefreshHandlers()
    activeApp = new ThoughtCollector(appEl, () => {
        if (isGuest) window.location.replace(window.location.pathname)
        else showAuthView()
    })
}

function showDocs() {
    if (activeApp) { activeApp.destroy(); activeApp = null }
    if (activeAuth) { activeAuth.destroy(); activeAuth = null }
    applySavedTheme()
    appEl.innerHTML = `
        <div class="docs-page">
            <header class="docs-header">
                <button type="button" class="docs-back" id="docs-back-btn">&larr; back</button>
                <h1>thoughts</h1>
            </header>
            <div class="docs-body">
                <section>
                    <h2>what is this</h2>
                    <p>Write Markdown notes and link them together. Sign in to sync across devices, or continue as a guest to save notes only in this browser. Clearing site data deletes guest notes. Signing in opens a separate notebook.</p>
                </section>
                <section>
                    <h2>features</h2>
                    <ul>
                        <li>Markdown with live preview, tasks, tables and footnotes</li>
                        <li>LaTeX math rendering</li>
                        <li>code syntax highlighting</li>
                        <li>mermaid diagrams</li>
                        <li>folder organization</li>
                        <li>wikilinks and backlinks</li>
                        <li>graph view</li>
                        <li>command palette</li>
                        <li>light and dark themes, plus Typewriter, Gazette, Blueprint and Sketchbook</li>
                        <li>cloud sync</li>
                        <li>obsidian vault import</li>
                    </ul>
                </section>
                <section>
                    <h2>obsidian import</h2>
                    <p>import your entire obsidian vault in one click. hit “Import vault” on the Notes page or open the command palette (<code>Ctrl/Cmd + P</code>) and run “Import Obsidian Vault”. pick your vault folder and all Markdown files come in with their folder structure intact. <code>.obsidian</code> and <code>.trash</code> are skipped automatically.</p>
                    <p style="margin-top: 0.6rem;">imports are one-way snapshots. after import, the browser app syncs your notes through your private cloud vault.</p>
                </section>
                <section>
                    <h2>keys</h2>
                    <div class="docs-keys">
                        <div><kbd>Ctrl/Cmd + P</kbd> command palette</div>
                        <div><kbd>Ctrl/Cmd + O</kbd> search titles, folders and cached text</div>
                        <div><kbd>Ctrl/Cmd + S</kbd> save</div>
                        <div><kbd>Ctrl/Cmd + K</kbd> insert a link while editing</div>
                        <div><kbd>Ctrl/Cmd + B</kbd> bold</div>
                        <div><kbd>Ctrl/Cmd + I</kbd> italic</div>
                    </div>
                </section>
                <section class="docs-footer-section">
                    <p>made by Srujan Yamali &middot; Berkeley, CA &middot; 2026</p>
                </section>
            </div>
        </div>
    `
    document.getElementById('docs-back-btn').addEventListener('click', () => {
        showAuthView()
    })
}

// When session expires (token can't be refreshed), go back to login
setSessionExpiredHandler(() => {
    showAuthView()
})

// localStorage is a hard ~5 MB per origin. Once it fills, every write fails —
// including the offline queue's rescue copies of unsaved notes — and the app
// would otherwise carry on looking like it was saving. This does not clear on
// its own, so it gets a banner rather than a toast that scrolls away.
let _storageBanner = null
setStorageFullHandler(() => {
    if (_storageBanner) return
    _storageBanner = document.createElement('div')
    _storageBanner.className = 'storage-full-banner'
    _storageBanner.setAttribute('role', 'alert')
    _storageBanner.textContent =
        'This browser\u2019s local storage is full, so notes may not be saved. ' +
        'Free up space for this site, then reload.'
    const dismiss = document.createElement('button')
    dismiss.type = 'button'
    dismiss.setAttribute('aria-label', 'Dismiss')
    dismiss.textContent = '\u00d7'
    dismiss.addEventListener('click', () => {
        _storageBanner.remove()
        _storageBanner = null
    })
    _storageBanner.appendChild(dismiss)
    document.body.appendChild(_storageBanner)
})

function init() {
    // Fast auth check — just look for token in localStorage (no network call)
    if (isGuest || auth.isAuthed()) {
        // Show app immediately from local cache, token refresh happens async
        showAppView()
    } else {
        showAuthView()
    }
}

// Run init as soon as possible
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
} else {
    init()
}
