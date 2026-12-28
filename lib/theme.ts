import { cookies } from 'next/headers'

export type Theme = 'light' | 'dark'

export const THEME_COOKIE = 'thrifted-theme'

/**
 * Reads the saved theme with Next.js 16's async cookies() so the root layout can
 * set data-theme before first paint — no flash of the wrong theme.
 */
export async function getTheme(): Promise<Theme> {
  const store = await cookies()
  return store.get(THEME_COOKIE)?.value === 'dark' ? 'dark' : 'light'
}
