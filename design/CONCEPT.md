# Thoughts

A writer should be able to find the right note, change a sentence and move on while the upload finishes. That sequence guided the layout and the storage work.

## Find the right note

[ProjDash’s verification notes](../../../Randomprojects/projdash%20board/VERIFICATION.md) and [Folio’s design study](../../Folio/design/CONCEPT.md) informed the quiet navigation, violet selection and aligned rows. The key test here was two notes called “Ideas” in different folders. Putting the folder beside each title lets the writer choose directly. Recent and Starred support returning to work. The Folders view remains available for organizing a vault.

[Linear’s design refresh](https://linear.app/now/behind-the-latest-design-refresh) informed the visual hierarchy. The sidebar is quieter than the working area, and the primary action stays at the top right. [Ramp’s navigation](https://support.ramp.com/ramp-navigation-for-admins/) and [Notion’s search](https://www.notion.com/help/search) informed the persistent search entry. Cmd/Ctrl+O searches titles, folders and locally cached text. Cmd/Ctrl+K inserts a link while writing.

[View the library](../output/playwright/home-final.png)

## Keep the page in view

[Figma’s UI3 redesign](https://www.figma.com/blog/behind-our-redesign-ui3/) informed the collapsible panels and compact tools. The writer can compare source and preview on desktop. On a phone the page gets the full width, with Edit, Preview and Save in reach. Checking a task preserves open callouts and properties.

[Desktop editor](../output/playwright/editor-final.png) · [Phone preview](../output/playwright/mobile.png)

The [Obsidian syntax guide](https://help.obsidian.md/obsidian-flavored-markdown) and [link examples](https://help.obsidian.md/links) informed the parser cases. A literal wikilink inside code must stay out of backlinks. A quoted task must change the right line even if two items have identical labels. The preview and the note index share parsing rules. Embeds expand one level. Vault imports cover Markdown files, and plugin execution and attachment libraries are outside this implementation.

## Leave safely

A confirmed save can release navigation once a local recovery copy exists. Sync status distinguishes queued work from uploaded work. Reads share in-flight downloads, and an older response cannot overwrite a newer local save.

The screenshots use a synthetic vault. In a local browser with a simulated 2.5-second upload, a cached note opened about 80 ms after save confirmation. Reopening and editing the original during that upload left the newer text in simulated storage. This measurement describes one local interaction. The packaged build displayed the sign-in screen. Live account sync and concurrent edits from separate devices remain unverified.

Run `npm run check` for parser, editing, storage, contrast, build and dependency checks.
