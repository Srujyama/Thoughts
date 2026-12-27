// The choice lasts for this document only. A guest tab can coexist with a
// signed-in tab, and switching modes reloads all in-memory state.
export const isGuest = new URLSearchParams(globalThis.location?.search).get('guest') === '1'

// Authoritative local files, separate from the disposable signed-in cache.
// A write is acknowledged only when its IndexedDB transaction has committed.
let connection
function openVault() {
    if (!connection) connection = new Promise((resolve, reject) => {
        const req = indexedDB.open('thoughts-guest', 1)
        req.onupgradeneeded = () => {
            const store = req.result.createObjectStore('files')
            store.createIndex('updated', 'updated_at')
        }
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    }).catch(err => {
        connection = null
        throw err
    })
    return connection
}

async function transact(mode, operation) {
    const db = await openVault()
    return new Promise((resolve, reject) => {
        const tx = db.transaction('files', mode)
        tx.onabort = () => reject(tx.error || new Error('Browser storage unavailable'))
        const request = operation(tx.objectStore('files'))
        tx.oncomplete = () => resolve(request.result)
    })
}

export const guestVault = {
    async listFiles() {
        const files = []
        await transact('readonly', store => {
            // Read the index keys alone, even when a note is several MB.
            const req = store.index('updated').openKeyCursor()
            req.onsuccess = () => {
                const cursor = req.result
                if (!cursor) return
                files.push({ path: cursor.primaryKey, updated_at: cursor.key, size: null })
                cursor.continue()
            }
            return req
        })
        return files
    },
    async readFileResult(path) {
        const file = await transact('readonly', store => store.get(path))
        return { content: file?.content ?? '', missing: !file }
    },
    async writeFile(path, content) {
        await transact('readwrite', store => store.put({ content, updated_at: new Date().toISOString() }, path))
    },
    async deleteFile(path) {
        await transact('readwrite', store => store.delete(path))
        return null
    },
}
