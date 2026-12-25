import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Inline small optimized product sample thumbnails (~15–45 KB each) so the app works reliably offline/PWA
    assetsInlineLimit: 65536,
  },
})
