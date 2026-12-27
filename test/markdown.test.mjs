import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseNote, properties, noteIndex, noteSection, splitTarget } from '../src/markdown.js'

const render = text => parseNote(text, true).html

test('CRLF properties preserve source positions, aliases, non-English tags and setext headings', () => {
    const source = '---\r\ntags: [Design, Café/notes]\r\naliases:\r\n - Ideas\r\n---\r\nMy **page**\r\n====\r\n\r\n- [ ] do it'
    const result = parseNote(source, true)
    assert.deepEqual(result.headings, [{ level: 1, lineIndex: 5, text: 'My page' }])
    assert.deepEqual([...result.tags], ['design', 'café/notes'])
    assert.match(result.html, /<details class="note-properties">/)
    assert.match(result.html, /data-task-line="8"/)
    assert.equal(properties('---\nbad: [\n---\nVisible'), null)
    assert.match(render('---\nbad: [\n---\nVisible'), /Visible/)
    assert.equal(properties('text\n---\nkey: value\n---'), null)
})

test('formatting, nested callouts, folding and a quoted task keep their structure', () => {
    const html = render('> [!tip]- **Hint**\n> Check ==*here*==\n>\n> > [!warning]+ Careful\n> > - [ ] same\n\n- [x] same\n\nAfter')
    assert.match(html, /<details class="callout callout-tip"><summary class="callout-title"><strong>Hint<\/strong>/)
    assert.match(html, /<mark><em>here<\/em><\/mark>/)
    assert.match(html, /callout-warning" open>/)
    assert.match(html, /data-task-line="4"/)
    assert.match(html, /data-task-line="6" checked/)
    assert.match(html, /<\/details>\s*<\/details>\s*<ul>/)
})

test('verbatim text, escapes and comments cannot feed tags or backlinks', () => {
    const text = [
        '~~~md', '# Hidden', '[[Ignored]] #ignored', '~~~', '',
        '    [[Indented]]', '', '`[[code]]` and \\[[escaped]] and \\#literal',
        '%% [[comment]]', '', '# Not a heading', '%%',
        '%%also hidden%% #日本語/本 [[Folder/Real#Heading|go]] #2024',
    ].join('\n')
    const result = parseNote(text, true)
    assert.deepEqual([...result.links], ['Folder/Real#Heading'])
    assert.deepEqual([...result.tags], ['日本語/本'])
    assert.deepEqual(result.headings, [])
    assert.doesNotMatch(result.html, /also hidden|Not a heading/)
    assert.match(result.html, /<code>\[\[code\]\]<\/code>/)
})

test('resolve explicit paths, relative Markdown URLs, imported vault roots, aliases and sibling titles', () => {
    const file = (path, title, content = '') => ({ path, title, content })
    const a = file('vault/research/ideas.md', 'Ideas', '---\naliases: [Plans]\n---\n')
    const b = file('vault/reading/ideas.md', 'Ideas')
    const from = file('vault/research/field-notes.md', 'Field notes')
    const resolve = noteIndex([b, a, from])
    assert.deepEqual(resolve('Ideas', from), [a])
    assert.deepEqual(resolve('Plans#topic', from), [a])
    assert.deepEqual(resolve('Ideas', {path: 'elsewhere/other.md'}), [b, a])
    assert.deepEqual(resolve('Reading/Ideas#^block', from), [b])
    assert.deepEqual(resolve('../research/Field%20notes.md#Title', b), [from])
    assert.deepEqual(resolve('#Heading', from), [from])
    assert.deepEqual(splitTarget('file.md#A%20B'), { name: 'file.md', fragment: 'A B' })
    assert.deepEqual([...parseNote('[go](../research/Field%20notes.md#Title)').links], ['../research/Field%20notes.md#Title'])
})

test('section and block embeds end at the correct boundary', () => {
    const source = '# Top\n## One\nFirst ^first\n### Detail\nOK\n## Two\nElse\n\n- a\n- b\n\n^list'
    assert.equal(noteSection(source, 'Top#One').source, '## One\nFirst ^first\n### Detail\nOK')
    assert.equal(noteSection(source, '^first').source, 'First ^first')
    assert.equal(noteSection(source, '^list').source.trim(), '- a\n- b')
    assert.equal(noteSection(source, 'Missing'), null)
    assert.match(render('![[A#^first]]'), /data-embed="A#\^first"/)
    assert.doesNotMatch(render(source), /\^first/)
})

test('table aliases, inline and named footnotes, math, HTML and literal prices', () => {
    const html = render('| Name | Link |\n| --- | --- |\n| Test | [[A\\|B]] |\n\nNote[^n-1] and ^[inline].\n\n[^n-1]: **source**\n\n$x_{1}$ and $5 to $10\n\n$$\ny = x_{1}\n$$\n\nPress <kbd>K</kbd>')
    assert.match(html, /<td><a class="wikilink" href="#" data-target="A">B<\/a><\/td>/)
    assert.equal((html.match(/class="footnote-ref"/g) || []).length, 2)
    assert.equal((html.match(/class="footnotes"/g) || []).length, 1)
    assert.match(html, /<strong>source<\/strong>/)
    assert.match(html, /data-display="true">y = x_\{1\}/)
    assert.match(html, /data-display="false">x_\{1\}/)
    assert.ok(html.includes('$5 to $10'))
    assert.match(html, /<kbd>K<\/kbd>/)
})

test('note data cannot inject markup into links or impersonate a preview task', () => {
    const html = render('[[a" onmouseover="x|<img src=x>]]\n\n<input data-task-line="1">\n\n[x](javascript:foo)')
    assert.doesNotMatch(html, /<img|<input|href="javascript:|" onmouseover="/)
})
