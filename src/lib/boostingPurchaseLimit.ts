import type { PlayCrowsServer } from '../server'

export function isLimitedBoostingPackage(server: PlayCrowsServer, packageId: string | null) {
  return server === 'v1' && /^boosting-(50|200|500|1000)$/.test(packageId ?? '')
}

export function isLimitedV3Package(server: PlayCrowsServer, packageId: string | null) {
  return server === 'v3' && (packageId === 'v3-starter-50' || packageId === 'v3-progression-200')
}

export class BoostingPurchaseLimitError extends Error {}

/** Check the entered Login ID before showing any payment instructions. */
export async function checkLimitedPackageEligibility(
  server: PlayCrowsServer,
  selectedPackageId: string | null,
  playerId: string,
  signal?: AbortSignal,
  paypalOrderId?: string | null,
) {
  const v3 = isLimitedV3Package(server, selectedPackageId)
  if (!v3 && !isLimitedBoostingPackage(server, selectedPackageId)) return
  const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '')
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Purchase availability is not configured.')

  const response = await fetch(`${url}/functions/v1/paypal-checkout`, {
    method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({
      action: v3 ? 'check-v3-package-eligibility' : 'check-boosting-eligibility',
      server,
      selectedPackageId,
      playerId: playerId.trim(),
      ...(paypalOrderId ? { paypalOrderId } : {}),
    }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
  })
  const payload = await response.json().catch(() => null)
  if (payload?.code === 'V1_BOOSTING_LIMIT' || payload?.code === 'V3_PACKAGE_LIMIT') {
    throw new BoostingPurchaseLimitError('This package has already been purchased or reserved.')
  }
  if (!response.ok || payload?.eligible !== true) throw new Error('Unable to check purchase availability.')
}
