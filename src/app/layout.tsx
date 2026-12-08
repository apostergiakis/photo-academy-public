import type { Metadata, Viewport } from 'next'
import { Inter, Instrument_Serif } from 'next/font/google'
import { currentAppearance, themeAttributes } from '@/domains/identity'
import { SwRegister } from './_components/SwRegister'
import './tokens.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })
const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
})

// The manifest link comes from src/app/manifest.ts. Colours are the light Ink --bg (spec 4.6, install metadata).
export const metadata: Metadata = {
  title: 'Photo Academy',
  appleWebApp: { capable: true, title: 'Academy', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
}

// The light and dark --bg: browser chrome follows the applied scheme (spec 4.5 §2); the manifest stays light.
const THEME_COLOR = { light: '#ffffff', dark: '#111111' } as const

/** The saved theme when signed in; Ink + System for visitors and when the profile read fails (spec 4.5 §3). */
async function theme() {
  const appearance = await currentAppearance()
  return themeAttributes(appearance?.status === 'loaded' ? { theme_accent: appearance.accent, theme_scheme: appearance.scheme } : null)
}

// viewport-fit=cover lets the tab bar use env(safe-area-inset-bottom).
export async function generateViewport(): Promise<Viewport> {
  const scheme = (await theme())['data-scheme']
  return {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor:
      scheme === 'system'
        ? [
            { media: '(prefers-color-scheme: light)', color: THEME_COLOR.light },
            { media: '(prefers-color-scheme: dark)', color: THEME_COLOR.dark },
          ]
        : THEME_COLOR[scheme],
  }
}

// Rendered on the server from the profile, so there is no inline script and no flash (secure-coding X4).
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${instrumentSerif.variable}`} {...await theme()}>
      <body>
        {children}
        <SwRegister />
      </body>
    </html>
  )
}
