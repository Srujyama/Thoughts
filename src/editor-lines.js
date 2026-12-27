// Leave composition, selection, undo and scrolling to the real textarea. A
// hidden copy measures soft wraps without inserting markup in the editable text.
// Chunking bounds the browser's range lookup cost on long notes.
const BLOCK = 128

export function lineOffsets(text) {
    const offsets = [0]
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) offsets.push(i + 1)
    return offsets
}

export function lineAt(offsets, position) {
    let low = 0, high = offsets.length
    while (low + 1 < high) {
        const mid = (low + high) >> 1
        if (offsets[mid] <= position) low = mid
        else high = mid
    }
    return low
}

export function attachLines(area, status) {
    const pane = area.parentElement
    const gutter = pane.querySelector('.line-gutter')
    const band = pane.querySelector('.line-band')
    const mirror = pane.querySelector('.line-measure')
    const range = document.createRange()
    let text, offsets, frame, metrics
    let visible = []
    let layoutChanged = true

    function sync() {
        const value = area.value
        if (value !== text) {
            text = value
            offsets = lineOffsets(text)
            const digits = Math.max(2, String(offsets.length).length)
            if (pane.style.getPropertyValue('--digits') !== String(digits)) {
                pane.style.setProperty('--digits', digits)
                layoutChanged = true
            }
            for (let n = 0; n < offsets.length; n += BLOCK) {
                const block = mirror.children[n / BLOCK] || mirror.appendChild(document.createElement('div'))
                const end = offsets[n + BLOCK] == null ? text.length : offsets[n + BLOCK] - 1
                // Keep a trailing empty row measurable, including a completely blank note.
                const part = text.slice(offsets[n], end) + '\u200b'
                if (block.firstChild?.data !== part) block.textContent = part
            }
            while (mirror.childElementCount > Math.ceil(offsets.length / BLOCK)) mirror.lastChild.remove()
        }

        if (layoutChanged || metrics?.width !== area.clientWidth) {
            const css = getComputedStyle(area)
            metrics = {
                width: area.clientWidth, top: parseFloat(css.paddingTop),
                height: parseFloat(css.lineHeight), left: parseFloat(css.paddingLeft),
            }
            const scrollbar = area.offsetWidth - metrics.width
            const width = parseFloat(css.width) - scrollbar - metrics.left - parseFloat(css.paddingRight)
            mirror.style.width = Math.max(0, width) + 'px'
            for (const prop of ['fontFamily', 'fontWeight', 'fontStyle', 'fontSize', 'lineHeight',
                'letterSpacing', 'wordSpacing', 'tabSize', 'textIndent', 'wordBreak', 'overflowWrap',
                'whiteSpace', 'fontVariantLigatures', 'textRendering']) mirror.style[prop] = css[prop]
            pane.style.setProperty('--row-height', css.lineHeight)
            layoutChanged = false
        }
    }

    function locationAt(index, pos = offsets[index]) {
        const block = Math.floor(index / BLOCK)
        range.setStart(mirror.children[block].firstChild, pos - offsets[block * BLOCK])
        range.collapse(true)
        let rect = range.getBoundingClientRect()
        // A caret between consecutive newlines has no client rect in Blink.
        // Measure the newline itself (or the final zero-width sentinel).
        if (!rect.height) {
            range.setEnd(range.startContainer, range.startOffset + 1)
            rect = range.getBoundingClientRect()
        }
        const base = mirror.getBoundingClientRect()
        // Range reports the font's ink box. Center it in its CSS line box.
        return {
            top: metrics.top + rect.top - base.top + (rect.height - metrics.height) / 2,
            left: metrics.left + rect.left - base.left,
        }
    }

    function position(pos) {
        sync()
        return { ...locationAt(lineAt(offsets, pos), pos), height: metrics.height }
    }

    function paint() {
        frame = 0
        if (!area.isConnected || !area.clientWidth) return
        sync()
        const caret = area.selectionDirection === 'backward' ? area.selectionStart : area.selectionEnd
        const current = lineAt(offsets, caret)
        const prefix = text.slice(offsets[current], caret)
        // Offsets are UTF-16 indices. Count a surrogate pair as one character.
        const column = 1 + prefix.length - (prefix.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length || 0)
        const label = `Ln ${current + 1}, Col ${column}`
        if (status.textContent !== label) status.textContent = label

        const scroll = area.scrollTop
        const height = area.clientHeight
        const activeY = locationAt(current, caret).top - scroll
        visible = []
        // Find the first visible logical line. Only materialize numbers for
        // rows on screen, even in a vault import with thousands of lines.
        if (gutter.clientWidth) {
            let lo = 0, hi = offsets.length
            while (lo < hi) {
                const mid = (lo + hi) >> 1
                if (locationAt(mid).top + metrics.height <= scroll) lo = mid + 1
                else hi = mid
            }
            for (let i = lo; i < offsets.length; i++) {
                const y = locationAt(i).top - scroll
                if (y >= height) break
                visible.push({ i, y })
            }
        }
        band.style.transform = `translateY(${activeY}px)`
        band.hidden = area.selectionStart !== area.selectionEnd
        visible.forEach(({ i, y }, slot) => {
            const el = gutter.children[slot] || gutter.appendChild(document.createElement('span'))
            if (el.dataset.line !== String(i)) {
                el.dataset.line = i
                el.textContent = i + 1
            }
            el.classList.toggle('current', i === current)
            el.style.transform = `translateY(${y}px)`
        })
        while (gutter.childElementCount > visible.length) gutter.lastChild.remove()
    }

    function update() {
        if (!frame) frame = requestAnimationFrame(paint)
    }
    function resize() { layoutChanged = true; update() }
    const observer = new ResizeObserver(resize)
    observer.observe(area)
    const theme = new MutationObserver(resize)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    document.fonts.addEventListener('loadingdone', resize)
    document.addEventListener('selectionchange', update)
    for (const event of ['input', 'selectionchange', 'select', 'focus', 'scroll', 'keyup', 'pointerup']) {
        area.addEventListener(event, update)
    }
    // Keep wheel and touch scrolling native across the entire textarea,
    // including its left padding. A click on a number selects its source line.
    area.addEventListener('mousedown', e => {
        if (e.button !== 0 || e.offsetX >= gutter.clientWidth) return
        const row = visible.find(({ y }) => y <= e.offsetY && e.offsetY < y + metrics.height)
        if (!row) return
        e.preventDefault()
        area.focus({ preventScroll: true })
        area.setSelectionRange(offsets[row.i], offsets[row.i + 1] ?? text.length)
        update()
    })
    update()
    return {
        update, position,
        destroy() {
            cancelAnimationFrame(frame)
            observer.disconnect()
            theme.disconnect()
            document.fonts.removeEventListener('loadingdone', resize)
            document.removeEventListener('selectionchange', update)
        },
    }
}
