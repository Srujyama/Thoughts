import MarkdownIt from 'markdown-it'
import footnote from 'markdown-it-footnote'
import mark from 'markdown-it-mark'
import { load, CORE_SCHEMA } from 'js-yaml'

// Keep source line numbers stable across properties, comments, callouts and
// footnotes. No transformation in this module is written back to the note.
const md = new MarkdownIt({ breaks: true, linkify: true, html: true }).use(footnote).use(mark)
const escape = md.utils.escapeHtml
// Preserve common HTML formatting without allowing note HTML to impersonate
// app controls. The complete preview is also sanitized before DOM insertion.
function safeMarkup(tokens, i) {
    return tokens[i].content.replace(/<[^>]*>/g, tag =>
        /^<\/?(?:br|hr|u|i|em|b|strong|s|del|mark|kbd|sup|sub|pre|code|small|center|details|summary|div|span|p|table|thead|tbody|tr|td|th)(?: open)?\s*\/?>$/i.test(tag)
            ? tag : escape(tag))
}
md.renderer.rules.html_block = md.renderer.rules.html_inline = safeMarkup
const normalize = s => s.normalize('NFC').trim().toLowerCase()
const pathKey = s => normalize(s).replace(/\.md$/i, '').replace(/[ _-]+/g, '-')
const values = val => (Array.isArray(val) ? val : [val]).filter(x => typeof x === 'string')
function decode(value) {
    try { return decodeURIComponent(value) } catch { return value }
}

export function properties(source) {
    if (!/^\uFEFF?---[ \t]*\n/.test(source)) return null
    const match = /^\uFEFF?---[ \t]*\n([\s\S]*?)^(?:---|\.\.\.)[ \t]*(?:\n|$)/m.exec(source)
    if (!match || match.index !== 0 || match[0].length > 65536) return null
    try {
        const data = load(match[1], { schema: CORE_SCHEMA, maxAliases: 0 }) ?? {}
        if (typeof data !== 'object' || Array.isArray(data)) return null
        return {
            raw: match[1].trimEnd(), length: match[0].length,
            aliases: values(data.aliases ?? data.alias),
            tags: values(data.tags ?? data.tag).flatMap(v => v.split(/[,\s]+/)).filter(Boolean)
                .map(t => normalize(t.replace(/^#/, ''))),
        }
    } catch { return null } // malformed YAML remains visible
}

export function splitTarget(target) {
    const [name, ...rest] = decode(target).split('#')
    return { name: name.trim(), fragment: rest.join('#').trim() }
}

// Prefer an explicit path, then a sibling, then an unambiguous title or
// alias. A duplicate title in unrelated folders needs a choice, never a guess.
export function noteIndex(files) {
    const paths = new Map(), names = new Map(), aliases = new Map()
    const add = (map, key, file) => {
        if (!map.has(key)) map.set(key, new Set())
        map.get(key).add(file)
    }
    for (const file of files) {
        add(paths, pathKey(file.path), file)
        add(names, pathKey(file.title), file)
        add(names, pathKey(file.path.split('/').pop()), file)
        if (file.content?.startsWith('---')) {
            for (const a of properties(file.content.replace(/\r\n/g, '\n'))?.aliases || []) add(aliases, pathKey(a), file)
        }
    }
    return (target, from) => {
        const { name } = splitTarget(target)
        if (!name) return from ? [from] : []
        const key = pathKey(name)
        const dir = from?.path?.split('/').slice(0, -1) || []
        const relative = [...dir]
        for (const part of key.split('/')) {
            if (part === '..') relative.pop()
            else if (part && part !== '.') relative.push(part)
        }
        const sibling = paths.get(pathKey(relative.join('/')))
        const exact = paths.get(key.replace(/^\//, ''))
        // A vault import keeps the selected directory as its outer folder.
        const vault = paths.get(pathKey(dir[0] + '/' + key.replace(/^\//, '')))
        const resolved = key.includes('/') ? (key.startsWith('.') ? sibling : vault || exact || sibling) : sibling || names.get(key)
        return [...(resolved || aliases.get(key) || [])]
    }
}

function wiki(target, label, embed) {
    const safe = escape(target)
    const content = escape(label || target)
    return embed
        ? `<span class="embed-block" data-embed="${safe}">${content}</span>`
        : `<a class="wikilink" href="#" data-target="${safe}">${content}</a>`
}
function math(content, display) {
    return `<span class="note-math" data-display="${display}">${escape(content)}</span>`
}
md.inline.ruler.before('escape', 'vault', (state, silent) => {
    const { src, pos, posMax } = state
    const first = src[pos]
    if (!'![$\\#%'.includes(first)) return false
    const text = src.slice(pos, posMax)
    const emit = (length, html) => {
        if (!silent) state.push('vault_inline', '', 0).content = html
        state.pos += length
        return true
    }
    if (first === '%' && text.startsWith('%%')) {
        const end = text.indexOf('%%', 2)
        if (end !== -1) return emit(end + 2, '')
    }
    if (first === '$' || first === '\\') {
        const m = text.match(/^\$\$([\s\S]+?)\$\$|^\\\[([\s\S]+?)\\\]|^\\\((.+?)\\\)|^\$(?!\s)([^$\n]*?\S)\$(?!\d)/)
        if (m) return emit(m[0].length, math(m[1] || m[2] || m[3] || m[4], !!(m[1] || m[2])))
    }
    if (state.linkLevel) return false
    if (first === '#' && (!pos || /[\s([]/.test(src[pos - 1]))) {
        const m = text.match(/^#([\p{L}\p{N}\p{M}_/-]+)/u)
        if (m && !/^\d+$/.test(m[1])) {
            if (!silent) state.env.tags.add(normalize(m[1]))
            return emit(m[0].length, `<button class="tag-pill" data-tag="${normalize(m[1])}">${m[0]}</button>`)
        }
    }
    const m = text.match(/^(!?)\[\[([^\]\n|]+)(?:\|([^\]\n]*))?\]\]/)
    if (!m || !m[2].trim()) return false
    const target = m[2].trim()
    if (!silent) state.env.links.add(target)
    return emit(m[0].length, wiki(target, m[3], !!m[1]))
})
md.renderer.rules.vault_inline = (tokens, i) => tokens[i].content

// A block comment can span blank paragraphs. A display equation can contain
// Markdown punctuation and newlines. Code fences consume their own bodies.
md.block.ruler.before('fence', 'vault_block', (state, start, end, silent) => {
    if (state.sCount[start] - state.blkIndent >= 4) return false
    const line = i => state.src.slice(state.bMarks[i] + state.tShift[i], state.eMarks[i]).trimEnd()
    const fence = line(start).slice(0, 2)
    if (fence !== '%%' && fence !== '$$') return false
    let last = start
    while (last < end && !(line(last).endsWith(fence) && (last > start || line(last).length >= 4))) last++
    if (last >= end) return false
    if (silent) return true
    if (fence === '$$') {
        const token = state.push('vault_inline', '', 0)
        token.map = [start, last + 1]
        token.content = math(state.getLines(start, last + 1, state.blkIndent, false).trim().slice(2, -2).trim(), true)
    }
    state.line = last + 1
    return true
}, { alt: ['paragraph'] })

md.core.ruler.before('inline', 'vault_structure', state => {
    const { tokens, env } = state
    const quotes = []
    tokens.forEach((t, i) => {
        if (t.type === 'blockquote_open') {
            const body = tokens[i + 2]
            const m = body?.type === 'inline' && body.content.match(/^\[!([\w-]+)\]([+-]?)[ \t]*([^\n]*)(?:\n|$)/)
            quotes.push(m)
            if (m) {
                const [, type, fold, title] = m
                t.type = 'callout_open'
                t.meta = { type: type.toLowerCase(), fold, title: title || type.toUpperCase() }
                body.content = body.content.slice(m[0].length)
                if (!body.content) tokens[i + 1].hidden = tokens[i + 3].hidden = true
            }
        } else if (t.type === 'blockquote_close') {
            const m = quotes.pop()
            if (m) { t.type = 'callout_close'; t.tag = m[2] ? 'details' : 'aside' }
        }
        if (t.map && ['paragraph_open', 'heading_open', 'list_item_open'].includes(t.type)) t.attrSet('data-line', t.map[0])
        if (t.type !== 'inline' || !t.map) return
        const task = tokens[i - 2]?.type === 'list_item_open' && t.content.match(/^\[([ xX])\](?:[ \t]+|$)/)
        if (task) {
            t.content = t.content.slice(task[0].length)
            t.meta = { task: task[1] !== ' ' }
        }
        const marker = t.content.match(/(?:^|[ \t\n])\^([\w-]+)\s*$/)
        if (marker && tokens[i - 1]?.type === 'paragraph_open') {
            t.content = t.content.slice(0, marker.index)
            const host = tokens[i - 1]
            let at = t.map
            if (!t.content) {
                const previous = tokens.slice(0, i - 1).reverse().find(p => p.map && p.level === host.level)
                if (previous) at = previous.map
            }
            host.attrSet('data-block', marker[1])
            host.hidden = false
            tokens[i + 1].hidden = false
            env.blocks.set(normalize(marker[1]), at)
        }
    })
})
md.renderer.rules.callout_open = (tokens, i, options, env) => {
    const { type, fold, title } = tokens[i].meta
    const tag = fold ? 'summary' : 'div'
    return `<${fold ? 'details' : 'aside'} class="callout callout-${type}"${fold === '+' ? ' open' : ''}><${tag} class="callout-title">${md.renderInline(title, { links: env.links, tags: env.tags })}</${tag}>`
}
md.renderer.rules.callout_close = (tokens, i) => `</${tokens[i].tag}>\n`
md.core.ruler.after('inline', 'vault_references', state => {
    const { tokens, env } = state
    tokens.forEach((t, i) => {
        if (t.type !== 'inline') return
        if (tokens[i - 1]?.type === 'heading_open') {
            const heading = tokens[i - 1]
            const text = t.children.map(c => c.content).join('').replace(/<[^>]*>/g, '')
            heading.attrSet('data-heading', text)
            env.headings.push({ text, lineIndex: heading.map[0], level: Number(heading.tag[1]) })
        }
        if (t.meta?.task !== undefined) {
            const cb = new state.Token('vault_inline', '', 0)
            cb.content = `<input type="checkbox" aria-label="Toggle task" data-task-line="${t.map[0]}"${t.meta.task ? ' checked' : ''}> `
            t.children.unshift(cb)
        }
        for (const c of t.children) {
            if (c.type !== 'link_open') continue
            const href = c.attrGet('href') || ''
            if (/^(?![a-z][\w+.-]*:|\/\/)(?:[^?#]+\.md(?:#.*)?|#.+)$/i.test(href)) {
                c.attrSet('class', 'wikilink')
                c.attrSet('data-target', href)
                env.links.add(href)
            } else if (/^https?:/i.test(href)) {
                c.attrSet('target', '_blank')
                c.attrSet('rel', 'noreferrer noopener')
            }
        }
    })
})

export function parseNote(source, render = false, docId) {
    source = source.replace(/\r\n?/g, '\n')
    const props = properties(source)
    const env = { docId, headings: [], blocks: new Map(), tags: new Set(props?.tags), links: new Set() }
    const body = props ? source.slice(0, props.length).replace(/[^\n]/g, '') + source.slice(props.length) : source
    const tokens = md.parse(body, env)
    if (render) {
        const fields = props?.raw ? `<details class="note-properties"><summary>Properties</summary><pre>${escape(props.raw)}</pre></details>` : ''
        env.html = fields + md.renderer.render(tokens, md.options, env)
    }
    return env
}

export function noteSection(source, fragment) {
    if (!fragment) return { source, line: 0 }
    const { headings, blocks } = parseNote(source)
    const parts = fragment.split('#').map(normalize)
    let range
    if (fragment.startsWith('^')) range = blocks.get(normalize(fragment.slice(1)))
    else {
        let first = 0, last = Infinity
        for (const part of parts) {
            const h = headings.find(h => h.lineIndex >= first && h.lineIndex < last && normalize(h.text) === part)
            if (!h) return null
            last = headings.find(n => n.lineIndex > h.lineIndex && n.level <= h.level)?.lineIndex ?? Infinity
            first = h.lineIndex + 1
            range = [h.lineIndex, last]
        }
    }
    if (!range) return null
    return { source: source.split('\n').slice(...range).join('\n'), line: range[0] }
}
