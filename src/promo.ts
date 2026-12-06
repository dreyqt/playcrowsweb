import type { Currency, FormData } from './types'
import type { PlayCrowsServer } from './server'
import { CURRENCY_META } from './constants'
import { useEffect, useState } from 'react'

/** V1 December voucher; PayPal remains available at the regular price. */
export const EARLY_PROMO_CODE = 'V1DEC50'
export const EARLY_PROMO_DISCOUNT_PERCENT = 50

/*
 * Valid from December 6 noon to December 7 noon, 2026 (GMT+8).
 * The exclusive cutoff is December 7 at noon (04:00 UTC).
 * Keep synchronized with the current voucher in submit-donation. Historical
 * PayPal promotion constants deliberately remain separate.
 */
export const EARLY_PROMO_START_ISO = '2026-12-06T04:00:00.000Z'
export const EARLY_PROMO_END_ISO = '2026-12-07T04:00:00.000Z'

export const V1_EVENT_CUMULATIVE_MULTIPLIER = 4
export const EARLY_PROMO_START_DISPLAY = formatExclusiveEndForSingapore(EARLY_PROMO_START_ISO)

/** Human-readable exclusive cutoff, matching the advertised noon deadline. */
export const EARLY_PROMO_END_DISPLAY = formatExclusiveEndForSingapore(EARLY_PROMO_END_ISO)

function formatExclusiveEndForSingapore(exclusiveEndIso: string) {
  const cutoff = new Date(exclusiveEndIso)
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Singapore',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(cutoff)
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Singapore',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(cutoff)

  return `${date} · ${time === '12:00 PM' ? '12:00 noon' : time} GMT+8 Singapore Time`
}

export interface PromoApplyResult {
  success: boolean
  message: string
}

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase()
}

export function isEarlyPromoActive(server: PlayCrowsServer, now = new Date()) {
  return server === 'v1' &&
    now.getTime() >= Date.parse(EARLY_PROMO_START_ISO) &&
    now.getTime() < Date.parse(EARLY_PROMO_END_ISO)
}

export type V1EventPhase = 'upcoming' | 'active' | 'ended'

export function getV1EventPhase(server: PlayCrowsServer, now = new Date()): V1EventPhase {
  if (server !== 'v1' || now.getTime() >= Date.parse(EARLY_PROMO_END_ISO)) return 'ended'
  return now.getTime() < Date.parse(EARLY_PROMO_START_ISO) ? 'upcoming' : 'active'
}

/** Refresh announcements and checkout screens at both noon boundaries and on tab return. */
export function useV1EventPhase(server: PlayCrowsServer) {
  const [phase, setPhase] = useState(() => getV1EventPhase(server))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      if (timer) clearTimeout(timer)
      const now = Date.now()
      setPhase(getV1EventPhase(server, new Date(now)))
      const nextBoundary = [Date.parse(EARLY_PROMO_START_ISO), Date.parse(EARLY_PROMO_END_ISO)]
        .find(boundary => boundary > now)
      if (nextBoundary) timer = setTimeout(refresh, Math.min(nextBoundary - now, 2147483647))
    }
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      if (timer) clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [server])
  return phase
}

export function useEarlyPromoActive(server: PlayCrowsServer) {
  return useV1EventPhase(server) === 'active'
}

/** Estimate only; the server determines eligibility from the trusted order time. */
export function getEventCumulativeValue(
  server: PlayCrowsServer,
  packageAmount: number,
  quantity = 1,
  category?: string,
  now = new Date()
) {
  const multiplier = isEarlyPromoActive(server, now)
    ? V1_EVENT_CUMULATIVE_MULTIPLIER
    : server === 'v2' && category === 'boosting' ? 2 : 1
  return roundMoney(packageAmount * quantity * multiplier)
}

export function isPromoPaymentEligible(paymentMethod: FormData['paymentMethod']) {
  // A not-yet-selected method may preview the offer; selecting PayPal clears it.
  return paymentMethod === null || ['gcash', 'wise', 'bybit'].includes(paymentMethod)
}

export function isPackageEligibleForPromo(
  server: PlayCrowsServer,
  data: FormData,
  selectedPackageAmount: number | null
) {
  if (server !== 'v1' || selectedPackageAmount === null) {
    return false
  }

  return Number(data.amount) === selectedPackageAmount * Number(data.packageQuantity)
}

export function getPackageAmountInCurrency(
  packageAmountUsd: number,
  currency: Currency,
  quantity = 1
) {
  const rate = CURRENCY_META[currency]?.rateFromUSD ?? 1
  return roundMoney(packageAmountUsd * quantity * rate)
}

export function getDiscountedPackageAmount(
  packageAmountUsd: number,
  currency: Currency,
  quantity = 1
) {
  const originalAmount = getPackageAmountInCurrency(
    packageAmountUsd,
    currency,
    quantity
  )

  return roundMoney(
    originalAmount *
      (1 - EARLY_PROMO_DISCOUNT_PERCENT / 100)
  )
}

export function formatCurrencyAmount(
  currency: Currency,
  amount: number
) {
  const meta = CURRENCY_META[currency]

  return `${meta.symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

function roundMoney(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}
