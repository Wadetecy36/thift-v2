
import { useCallback, useEffect, useState } from 'react'

import { INTRO_COOKIE } from '@/v0/lib/brand'
import { LoadingScreen } from './loading-screen'

/**
 * One short branded intro per browser session. The cookie is read on the server
 * so repeat visits never flash the overlay, and it is set again only when the
 * intro is actually shown.
 */
export function BrandLoadingScreen({ initialVisible }: { initialVisible: boolean }) {
  const [visible, setVisible] = useState(initialVisible)

  const handleComplete = useCallback(() => {
    try {
      document.cookie = `${INTRO_COOKIE}=1; path=/; samesite=lax`
    } catch {
      // Ignore cookie access errors in restricted browsing contexts.
    }
    setVisible(false)
  }, [])

  useEffect(() => {
    const replay = () => setVisible(true)
    window.addEventListener('thrifted:replay-intro', replay)
    return () => window.removeEventListener('thrifted:replay-intro', replay)
  }, [])

  return <LoadingScreen visible={visible} onComplete={handleComplete} />
}
