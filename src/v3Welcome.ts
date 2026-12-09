import { useEffect, useState } from 'react'
import type { PlayCrowsServer } from './server'

export const V3_WELCOME_START = '2026-12-08T16:00:00.000Z'
export const V3_WELCOME_END = '2026-12-10T15:59:00.000Z'
export const V3_WELCOME_CODE = 'V3WELCOME10'
export const V3_WELCOME_PERCENT = 10
export type V3WelcomeDiscount = 0 | typeof V3_WELCOME_PERCENT

export function getV3WelcomeDiscount(server: PlayCrowsServer, now = Date.now()): V3WelcomeDiscount {
  return server === 'v3' && now >= Date.parse(V3_WELCOME_START) && now < Date.parse(V3_WELCOME_END)
    ? V3_WELCOME_PERCENT
    : 0
}

export function useV3WelcomeDiscount(server: PlayCrowsServer) {
  const [discount, setDiscount] = useState(() => getV3WelcomeDiscount(server))
  useEffect(() => {
    if (server !== 'v3') return
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timer)
      const now = Date.now()
      setDiscount(getV3WelcomeDiscount(server, now))
      const next = [Date.parse(V3_WELCOME_START), Date.parse(V3_WELCOME_END)].find(boundary => boundary > now)
      if (next) timer = setTimeout(refresh, Math.min(next - now, 2_147_483_647))
    }
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [server])
  return discount
}
