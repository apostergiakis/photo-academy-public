import type { MetadataRoute } from 'next'

// Literal colours are the light Ink --bg: the manifest cannot read CSS variables (spec 4.6 §7).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Photo Academy',
    short_name: 'Academy',
    description: 'Short photography lessons that send you outside to shoot.',
    id: '/',
    start_url: '/learn',
    scope: '/',
    display: 'standalone',
    theme_color: '#ffffff',
    background_color: '#ffffff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
