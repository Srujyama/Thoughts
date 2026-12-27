const _scripts = new Map()

export function loadScript(src) {
    if (_scripts.has(src)) return _scripts.get(src)
    const p = new Promise(resolve => {
        const el = document.createElement('script')
        el.src = src
        el.async = true
        el.crossOrigin = 'anonymous'
        el.onload = () => resolve(true)
        el.onerror = () => resolve(false)
        document.head.appendChild(el)
    })
    _scripts.set(src, p)
    return p
}

// ── Mermaid ───────────────────────────────────────────────────
// By far the biggest of the four. Only ever fetched for a note that actually
// contains a diagram.
let _mermaidPromise = null

export function ensureMermaid() {
    if (window.mermaid) return Promise.resolve(true)
    if (_mermaidPromise) return _mermaidPromise
    // Pin the exact release: a floating major tag can change behavior or ship a
    // regression without this app changing at all. 11.16.0 includes the 2026
    // class/style injection fixes from the 11.15 security release.
    _mermaidPromise = loadScript('https://cdn.jsdelivr.net/npm/mermaid@11.16.0/dist/mermaid.min.js')
        .then(ok => ok && !!window.mermaid)
    return _mermaidPromise
}
