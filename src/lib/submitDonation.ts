import type { FormData as DonationFormData } from '../types'
import type { PlayCrowsServer } from '../server'
import { CURRENCY_META } from '../constants'
import { V3_STARTER_PACKAGE_ID } from '../v3GiftPackages'

export interface DonationResponse {
  success: true
  message: string
  donation: {
    id: string
    referenceCode: string
    createdAt: string
    status: 'pending' | 'approved' | 'rejected'
  }
}

interface SubmitDonationOptions {
  server: PlayCrowsServer
  data: DonationFormData
  selectedPackageAmount: number | null
  selectedPackageId: string | null
  selectedPackageTitle: string | null
  promoCode: string | null
}

function getRequiredEnvironmentVariable(name: string, value?: string) {
  if (!value) {
    throw new Error(`${name} is missing. Add it to your Vercel environment variables and redeploy.`)
  }
  return value.replace(/\/$/, '')
}

export async function submitDonation({
  server,
  data,
  selectedPackageAmount,
  selectedPackageId,
  selectedPackageTitle,
  promoCode,
}: SubmitDonationOptions): Promise<DonationResponse> {
  if (!data.paymentMethod) throw new Error('Please select a payment method before submitting.')

  const amount = data.amount.trim()
  const packageQuantity = Number(data.packageQuantity)

  if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    throw new Error('The selected support amount is invalid.')
  }
  if (!Number.isInteger(packageQuantity) || packageQuantity < 1 || packageQuantity > 999) {
    throw new Error('The selected package quantity is invalid.')
  }

  const supabaseUrl = getRequiredEnvironmentVariable('VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL)
  const publishableKey = getRequiredEnvironmentVariable('VITE_SUPABASE_PUBLISHABLE_KEY', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)

  const body = new globalThis.FormData()
  let deviceId = localStorage.getItem('playcrows_device_id')
  if (!deviceId) {
    deviceId = crypto.randomUUID()
    localStorage.setItem('playcrows_device_id', deviceId)
  }
  body.append('server', server)
  body.append('deviceId', deviceId)
  body.append('playerId', data.playerId.trim())
  body.append('username', data.username.trim())
  body.append('currency', data.currency)
  // Let the server reject a stale checkout quote before storing its receipt.
  body.append('quotedCurrencyRate', String(CURRENCY_META[data.currency].rateFromUSD))
  body.append('amount', amount)
  body.append('amountMode', 'package')
  body.append('packageQuantity', String(packageQuantity))
  body.append('paymentMethod', data.paymentMethod)
  if (data.receiptFile) body.append('receipt', data.receiptFile)
  body.append('website', '')

  if (selectedPackageAmount !== null) body.append('selectedPackageAmount', String(selectedPackageAmount))
  if (selectedPackageId) body.append('selectedPackageId', selectedPackageId)
  if (selectedPackageTitle) body.append('selectedPackageTitle', selectedPackageTitle)
  if (server === 'v3' && selectedPackageId === V3_STARTER_PACKAGE_ID) {
    body.append('v3StarterGearSelection', 'true')
  }
  if (data.additionalNotes.trim()) body.append('additionalNotes', data.additionalNotes.trim())
  body.append('eventBonusSelections', JSON.stringify(data.eventBonusSelections ?? {}))
  if (promoCode) body.append('promoCode', promoCode)
  if (data.paymentMethod !== 'paypal' && !data.receiptFile) {
    throw new Error('Please upload your payment receipt before submitting.')
  }

  if (data.paymentMethod === 'paypal') {
    if (data.paypalOrderId) body.append('paypalOrderId', data.paypalOrderId)
    if (data.paypalCaptureId) body.append('paypalCaptureId', data.paypalCaptureId)
    if (data.paypalPaymentStatus) body.append('paypalPaymentStatus', data.paypalPaymentStatus)
  }

  const response = await fetch(`${supabaseUrl}/functions/v1/submit-donation`, {
    method: 'POST',
    headers: { apikey: publishableKey },
    body,
  })

  let payload: unknown
  try { payload = await response.json() } catch { payload = null }

  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : `Submission failed with status ${response.status}.`
    throw new Error(message)
  }

  return payload as DonationResponse
}
