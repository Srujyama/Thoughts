import {
    NotebookPen, PanelLeft, Search, Command, Network, Settings, Ellipsis,
    FileText, Folder, FolderOpen, FolderInput, FolderPlus, Pencil, Trash2,
    Plus, Star, ChevronDown, ChevronRight, SquarePen, Upload, ArrowLeft, ListTree, ArrowDownWideNarrow,
    Bold, Italic, Strikethrough, Code, SquareCode, Quote, List, ListOrdered,
    ListChecks, Link2, Image, Minus, Table2, Highlighter, Hash,
} from 'lucide'

const icons = {
    NotebookPen, PanelLeft, Search, Command, Network, Settings, Ellipsis,
    FileText, Folder, FolderOpen, FolderInput, FolderPlus, Pencil, Trash2,
    Plus, Star, ChevronDown, ChevronRight, SquarePen, Upload, ArrowLeft, ListTree, ArrowDownWideNarrow,
    bold: Bold, italic: Italic, strikethrough: Strikethrough, code: Code, codeblock: SquareCode,
    quote: Quote, ul: List, ol: ListOrdered, task: ListChecks, link: Link2, image: Image,
    hr: Minus, table: Table2, highlight: Highlighter, tag: Hash,
}
const cache = new Map()
// Only bundled Lucide geometry enters these SVGs.
export function icon(name) {
    if (!icons[name]) return ''
    if (!cache.has(name)) {
        const paths = icons[name].map(([tag, attrs]) =>
            `<${tag} ${Object.entries(attrs).map(([k,v]) => `${k}="${v}"`).join(' ')}/>`
        ).join('')
        cache.set(name, `<svg class="glyph" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`)
    }
    return cache.get(name)
}
