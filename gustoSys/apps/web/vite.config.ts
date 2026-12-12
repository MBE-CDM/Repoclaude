import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icone.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'GustoSys — Caisse',
        short_name: 'GustoSys',
        description: 'Caisse enregistreuse et gestion pour snack',
        lang: 'fr',
        theme_color: '#B91C1C',
        background_color: '#0f172a',
        display: 'standalone',
        // Paysage conseillé sur tablette ; libre sur iPhone (portrait).
        orientation: 'any',
        start_url: '/caisse',
        icons: [
          { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icone.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          { urlPattern: /\/api\/fichiers\/produits\//, handler: 'CacheFirst', options: { cacheName: 'photos-produits', expiration: { maxEntries: 200 } } },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    proxy: { '/api': 'http://localhost:3001' },
  },
  preview: { port: 4173, proxy: { '/api': 'http://localhost:3001' } },
});
