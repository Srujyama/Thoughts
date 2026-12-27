import { defineConfig } from 'vite'

export default defineConfig({
    // All VITE_* env vars in .env.local are available in the browser via import.meta.env
    envPrefix: 'VITE_',

    build: {
        outDir: 'dist',
        emptyOutDir: true,
        sourcemap: false,
        rollupOptions: {
            output: {
                // UI changes shouldn't invalidate the cached Firebase runtime.
                manualChunks(id) {
                    if (/node_modules\/(?:@firebase|firebase)\//.test(id)) return 'firebase'
                },
            },
        },
    },

    server: {
        port: 5174,
        strictPort: true,
    },

    preview: {
        port: 4173,
        strictPort: true,
    },
})
