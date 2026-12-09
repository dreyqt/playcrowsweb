import { withSupabase } from 'npm:@supabase/server@^1'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_PACKAGE_QUANTITY = 999
const V1_BOOSTING_LIMIT_MESSAGE = 'Each V1 Boosting package can be purchased only once per account. This tier is already purchased or awaiting payment review.'

function isV1Boosting(server: string, packageId: string) {
  return server === 'v1' && /^boosting-(50|200|500|1000)$/.test(packageId)
}

function isV3LimitedPackage(server: string, packageId: string) {
  return server === 'v3' && (packageId === 'v3-starter-50' || packageId === 'v3-progression-200')
}

function v3LimitResponse(message = 'This PlayCrows V3 package can be purchased once per account and is already purchased or awaiting payment review.') {
  return jsonResponse({ error: message, code: 'V3_PACKAGE_LIMIT' }, 409)
}

async function checkV3PackageEligibility(client: any, playerId: string, packageId: string, paypalOrderId: string | null = null) {
  const { data, error } = await client.rpc('check_v3_shop_package_eligibility', {
    p_player_id: playerId, p_package_id: packageId, p_paypal_order_id: paypalOrderId,
  })
  if (error) throw new Error('Unable to check purchase eligibility. Please try again before paying.')
  return data === true
}

function boostingLimitResponse(message = V1_BOOSTING_LIMIT_MESSAGE) {
  return jsonResponse({ error: message, code: 'V1_BOOSTING_LIMIT' }, 409)
}

async function checkBoostingEligibility(client: any, playerId: string, packageId: string, paypalOrderId: string | null = null) {
  const { data, error } = await client.rpc('check_v1_boosting_eligibility', {
    p_player_id: playerId, p_package_id: packageId, p_paypal_order_id: paypalOrderId,
  })
  if (error) throw new Error('Unable to check purchase eligibility. Please try again before paying.')
  return data === true
}

interface GiftPackageDefinition {
  title: string
  amount: number
  previousTitle?: string
}

/* Keep synchronized with src/giftPackageData.ts and submit-donation. */
const V1_GIFT_PACKAGES: Record<string, GiftPackageDefinition> = {
  'december-supply-50': { title: 'DECEMBER PACKAGE', amount: 50 },
  'december-supply-100': { title: 'DECEMBER PACKAGE', amount: 100 },
  'december-supply-200': { title: 'DECEMBER PACKAGE', amount: 200 },
  'december-supply-500': { title: 'DECEMBER PACKAGE', amount: 500 },
  'december-supply-1000': { title: 'DECEMBER PACKAGE', amount: 1000 },
  'november-supply-50': { title: 'NOVEMBER PACKAGE', amount: 50 },
  'november-supply-100': { title: 'NOVEMBER PACKAGE', amount: 100 },
  'november-supply-200': { title: 'NOVEMBER PACKAGE', amount: 200 },
  'november-supply-500': { title: 'NOVEMBER PACKAGE', amount: 500 },
  'november-supply-1000': { title: 'NOVEMBER PACKAGE', amount: 1000 },
  'currency-5': { title: 'Diamond Package', amount: 5 },
  'currency-10': { title: 'Diamond Package', amount: 10 },
  'currency-50': { title: 'Diamond Package', amount: 50 },
  'currency-100': { title: 'Diamond Package', amount: 100 },
  'currency-200': { title: 'Diamond Package', amount: 200 },
  'currency-500': { title: 'Diamond Package', amount: 500 },
  'currency-1000': { title: 'Diamond Package', amount: 1000 },
  'support-skill-bundle': { title: 'SKILL BUNDLE', amount: 15 },
  'support-guild-bundle': { title: 'GUILD BUNDLE', amount: 20 },
  'support-job-advance': { title: 'JOB ADVANCE PACKAGE', amount: 25 },
  'support-awakening': { title: 'AWAKENING PACKAGE', amount: 25 },
  'support-alchemy-pack': { title: 'ALCHEMY PACK', amount: 20 },
  'support-nc-gears-starter': { title: 'NC GEARS STARTER', amount: 100 },
  'support-4th-job-advance': { title: '4TH JOB ADVANCE PACK', amount: 200 },
  'support-change-character-name': { title: 'CHANGE CHARACTER NAME', amount: 200 },
  'support-intermediate-codex': { title: 'INTERMEDIATE CODEX', amount: 100 },
  'support-blessing-exp': { title: 'BLESSING EXP', amount: 100 },
  'support-class-change-50': { title: 'CLASS CHANGE', amount: 50 },
  'support-class-change-200': { title: 'CLASS CHANGE', amount: 200 },
  'support-class-change-500': { title: 'CLASS CHANGE', amount: 500 },
  'september-supply-50': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 50 },
  'september-supply-100': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 100 },
  'september-supply-500': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 500 },
  'september-supply-1000': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 1000 },
  'october-supply-50': { title: 'OCTOBER PACKAGE', amount: 50 },
  'october-supply-100': { title: 'OCTOBER PACKAGE', amount: 100 },
  'october-supply-500': { title: 'OCTOBER PACKAGE', amount: 500 },
  'october-supply-1000': { title: 'OCTOBER PACKAGE', amount: 1000 },
  'boosting-50': { title: 'BOOSTING PACKAGE', amount: 50 },
  'boosting-200': { title: 'BOOSTING PACKAGE', amount: 200 },
  'boosting-500': { title: 'BOOSTING PACKAGE', amount: 500 },
  'boosting-1000': { title: 'BOOSTING PACKAGE', amount: 1000 },
}


// Retain V2 prices to verify payments already completed before the server merge.
const V2_GIFT_PACKAGES: Record<string, GiftPackageDefinition> = {
  'currency-5': { title: 'Diamond Package', amount: 5 },
  'currency-10': { title: 'Diamond Package', amount: 10 },
  'currency-50': { title: 'Diamond Package', amount: 50 },
  'currency-100': { title: 'Diamond Package', amount: 100 },
  'currency-200': { title: 'Diamond Package', amount: 200 },
  'currency-500': { title: 'Diamond Package', amount: 500 },
  'currency-1000': { title: 'Diamond Package', amount: 1000 },
  'support-skill-bundle': { title: 'SKILL BUNDLE', amount: 15 },
  'support-guild-bundle': { title: 'GUILD BUNDLE', amount: 20 },
  'support-job-advance': { title: 'JOB ADVANCE PACKAGE', amount: 25 },
  'support-nc-gears-starter': { title: 'NC GEARS STARTER', amount: 100 },
  'support-4th-job-advance': { title: '4TH JOB ADVANCE PACK', amount: 200 },
  'support-change-character-name': { title: 'CHANGE CHARACTER NAME', amount: 200 },
  'support-class-change-50': { title: 'CLASS CHANGE', amount: 50 },
  'support-class-change-200': { title: 'CLASS CHANGE', amount: 200 },
  'support-class-change-500': { title: 'CLASS CHANGE', amount: 500 },
  'september-supply-50': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 50 },
  'september-supply-100': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 100 },
  'september-supply-500': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 500 },
  'september-supply-1000': { title: 'SEPTEMBER SUPPLY PACKAGE', amount: 1000 },
  'october-supply-50': { title: 'OCTOBER PACKAGE', amount: 50 },
  'october-supply-100': { title: 'OCTOBER PACKAGE', amount: 100 },
  'october-supply-500': { title: 'OCTOBER PACKAGE', amount: 500 },
  'october-supply-1000': { title: 'OCTOBER PACKAGE', amount: 1000 },
  'boosting-50': { title: 'BOOSTING PACKAGE', amount: 50 },
  'boosting-200': { title: 'BOOSTING PACKAGE', amount: 200 },
  'boosting-500': { title: 'BOOSTING PACKAGE', amount: 500 },
  'boosting-1000': { title: 'BOOSTING PACKAGE', amount: 1000 },
}
// Provider reference for the updated Starter rewards. The internal purchase limit still uses v3-starter-50.
const V3_STARTER_GEAR_REFERENCE = 'v3-starter-50-gear-selection'

const V3_GIFT_PACKAGES: Record<string, GiftPackageDefinition> = {
  'v3-gift-10': { title: 'V3 $10 Pack', amount: 10 },
  'v3-gift-20': { title: 'V3 $20 Pack', amount: 20 },
  'v3-starter-50': { title: 'Starter Boost Package', amount: 50 },
  'v3-diamond-summon-100': { title: 'V3 Diamond & Summon I', amount: 100 },
  'v3-diamond-summon-200': { title: 'V3 Diamond & Summon II', amount: 200 },
  'v3-diamond-summon-500': { title: 'V3 Diamond & Summon III', amount: 500 },
  'v3-diamond-summon-1000': { title: 'V3 Diamond & Summon IV', amount: 1000, previousTitle: 'V3 Diamond & Summon III' },
  'v3-crafting-support-100': { title: 'Crafting & Refinement Support I', amount: 100 },
  'v3-crafting-support-200': { title: 'Crafting & Refinement Support II', amount: 200 },
  'v3-crafting-support-500': { title: 'Crafting & Refinement Master I', amount: 500, previousTitle: 'Crafting & Refinement Master' },
  'v3-crafting-support-1000': { title: 'Crafting & Refinement Master II', amount: 1000, previousTitle: 'Crafting & Refinement Master' },
  'v3-progression-200': { title: 'Additional Progression Support', amount: 200 },
}

const GIFT_PACKAGES_BY_SERVER = { v1: V1_GIFT_PACKAGES, v2: V2_GIFT_PACKAGES, v3: V3_GIFT_PACKAGES } as const
type PlayCrowsServer = keyof typeof GIFT_PACKAGES_BY_SERVER

function parseServer(value: unknown): PlayCrowsServer | null {
  return value === 'v1' || value === 'v2' || value === 'v3' ? value : null
}


function isRetiredMonthlyPackage(packageId: string) {
  return /^(?:september|october|november)-supply-/.test(packageId)
}


// December 9, 2026 in GMT+8. Keep the exact cutoff in sync with the storefront.
const V3_WELCOME_CODE = 'V3WELCOME10'
const V3_WELCOME_PERCENT = 10
const V3_WELCOME_START = Date.parse('2026-12-08T16:00:00Z')
const V3_WELCOME_END = Date.parse('2026-12-10T15:59:00Z')

function isV3WelcomeActive(timestamp: number) {
  return timestamp >= V3_WELCOME_START && timestamp < V3_WELCOME_END
}

function getV3PaidDiscount(originalAmount: number, paidAmount: number, invoiceId: unknown): number | null {
  if (Math.abs(paidAmount - originalAmount) < 0.001) return 0
  const invoice = /^PC-V3-WELCOME-(\d{13})-[a-f0-9]{8}$/.exec(String(invoiceId ?? ''))
  const discountedAmount = Math.round(originalAmount * (100 - V3_WELCOME_PERCENT)) / 100
  if (invoice && isV3WelcomeActive(Number(invoice[1])) && Math.abs(paidAmount - discountedAmount) < 0.001) {
    return V3_WELCOME_PERCENT
  }
  return null
}

const EARLY_PROMO_CODE = 'WEEKEND10'
const EARLY_PROMO_DISCOUNT_PERCENT = 10
// Exclusive cutoff: September 28, 2026 at 00:00 Singapore / GMT+8.
// Keep synchronized with src/promo.ts, submit-donation and recover-paypal-payment.
const EARLY_PROMO_END_TIMESTAMP = Date.parse('2026-09-27T16:00:00.000Z')

function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS_HEADERS })
}

function welcomePriceChangedResponse() {
  return jsonResponse({
    error: 'V3WELCOME10 has expired. Remove the code and create a new PayPal order at the regular price.',
    code: 'V3_WELCOME_PRICE_CHANGED',
  }, 409)
}

function mergedServerResponse() {
  return jsonResponse({ error: 'V2 has merged into V1. Please refresh the shop and purchase through V1.', code: 'V2_MERGED' }, 410)
}

function roundMoney(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

function buildCustomId(server: PlayCrowsServer, playerId: string, username: string) {
  // Keep Player ID in the legacy webhook's Username slot and Character in slot 4.
  // Server is stored in slot 3 so the V1/V2 metadata does not shift the webhook fields.
  return `PC|${playerId.trim()}|${server.toUpperCase()}|${username.trim()}`.slice(0, 127)
}

// Read the package/account from PayPal, never from capture request parameters.
function trustedPayPalPackage(order: any, server: PlayCrowsServer) {
  if (order?.purchase_units?.length !== 1) throw new Error('Invalid PlayCrows PayPal order.')
  const unit = order.purchase_units[0]
  const parts = String(unit.custom_id ?? '').split('|')
  const current = parts[2]?.toLowerCase()
  const legacy = parts[1]?.toLowerCase()
  const identity = parseServer(current) !== null
    ? { server: current, playerId: parts[1]?.trim() }
    : { server: legacy, playerId: parts[2]?.trim() }
  const description = String(unit.description ?? '').match(/^(.*?)\s+×(\d+)\s+\|\s+PlayCrows\s+(V1|V2|V3)$/i)
  if (parts[0] !== 'PC' || !identity.playerId || identity.server !== server || !description || description[3].toLowerCase() !== server) {
    throw new Error('The PayPal order does not match this PlayCrows server or account.')
  }
  const quantity = Number(description[2])
  const amount = Number(unit.amount?.value)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PACKAGE_QUANTITY || unit.amount?.currency_code !== 'USD' || !Number.isFinite(amount)) {
    throw new Error('The PayPal package amount or quantity is invalid.')
  }
  if (server === 'v3') {
    const packageId = unit.reference_id === V3_STARTER_GEAR_REFERENCE ? 'v3-starter-50' : String(unit.reference_id ?? '')
    if (!Object.hasOwn(V3_GIFT_PACKAGES, packageId)) throw new Error('The PayPal V3 package could not be verified.')
    const item = V3_GIFT_PACKAGES[packageId]
    const discountPercent = getV3PaidDiscount(item.amount * quantity, amount, unit.invoice_id)
    const orderTitle = description[1].trim()
    if ((item.title !== orderTitle && item.previousTitle !== orderTitle) || discountPercent === null) {
      throw new Error('The PayPal V3 package or price could not be verified.')
    }
    return { playerId: identity.playerId, packageId, quantity, amount, discountPercent }
  }
  const candidates = Object.entries(GIFT_PACKAGES_BY_SERVER[server]).filter(([, item]) =>
    item.title === description[1].trim() && (Math.abs(item.amount * quantity - amount) < 0.001 ||
      Math.abs(roundMoney(item.amount * quantity * (1 - EARLY_PROMO_DISCOUNT_PERCENT / 100)) - amount) < 0.001))
  if (candidates.length !== 1) throw new Error('The PayPal order package could not be verified.')
  return { playerId: identity.playerId, packageId: candidates[0][0], quantity, amount, discountPercent: 0 }
}

function getPayPalBaseUrl() {
  return Deno.env.get('PAYPAL_ENV')?.toLowerCase() === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com'
}

function getPayPalCredentials(server: PlayCrowsServer) {
  // V3 uses the same merchant credentials as V1. Order metadata still uses the shop server.
  const merchant = server === 'v3' ? 'v1' : server
  const suffix = merchant.toUpperCase()
  const clientId = Deno.env.get(`PAYPAL_CLIENT_ID_${suffix}`) || Deno.env.get('PAYPAL_CLIENT_ID')
  const clientSecret = Deno.env.get(`PAYPAL_CLIENT_SECRET_${suffix}`) || Deno.env.get('PAYPAL_CLIENT_SECRET')

  if (!clientId || !clientSecret) {
    throw new Error('PayPal server credentials are not configured.')
  }

  return { clientId, clientSecret }
}

async function getPayPalAccessToken(server: PlayCrowsServer) {
  const { clientId, clientSecret } = getPayPalCredentials(server)
  const auth = btoa(`${clientId}:${clientSecret}`)

  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  })

  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.access_token) {
    console.error('PayPal OAuth error:', payload)
    throw new Error('Unable to authenticate with PayPal.')
  }

  return String(payload.access_token)
}

function calculateAmount(server: PlayCrowsServer, packageDefinition: GiftPackageDefinition, quantity: number, promoCode: string) {
  const originalAmount = roundMoney(packageDefinition.amount * quantity)
  if (!promoCode) return originalAmount
  if (server === 'v3' || promoCode !== EARLY_PROMO_CODE) {
    throw new Error('Invalid redeem code.')
  }
  if (Date.now() >= EARLY_PROMO_END_TIMESTAMP) {
    throw new Error('The WEEKEND10 promotion has expired.')
  }
  return roundMoney(originalAmount * (1 - EARLY_PROMO_DISCOUNT_PERCENT / 100))
}

function maintenanceResponse() {
  return jsonResponse({
    error: 'The PlayCrows webshop is under maintenance. New payments are closed.',
    code: 'SHOP_MAINTENANCE',
  }, 503)
}

export default {
  fetch: withSupabase(
    { auth: 'publishable' },
    async (request, context) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS_HEADERS })
  }

  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405)

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON request.' }, 400)
  }

  const action = String(body.action ?? '').trim().toLowerCase()
  const underMaintenance = Deno.env.get('PLAYCROWS_SHOP_MAINTENANCE') !== 'off'
  if (underMaintenance && ['create', 'check-boosting-eligibility', 'check-v3-package-eligibility'].includes(action)) {
    return maintenanceResponse()
  }

  try {
    if (action === 'check-boosting-eligibility') {
      const server = parseServer(body.server)
      if (server === 'v2') return mergedServerResponse()
      const packageId = String(body.selectedPackageId ?? '').trim()
      const playerId = String(body.playerId ?? '').trim()
      const paypalOrderId = String(body.paypalOrderId ?? '').trim() || null
      if (!server || !GIFT_PACKAGES_BY_SERVER[server][packageId] || !playerId || playerId.length > 100) {
        return jsonResponse({ error: 'Please provide a valid server, package and account.' }, 400)
      }
      if (paypalOrderId && !/^[A-Z0-9]+$/i.test(paypalOrderId)) return jsonResponse({ error: 'Invalid PayPal order ID.' }, 400)
      if (isV1Boosting(server, packageId) && !await checkBoostingEligibility(context.supabaseAdmin, playerId, packageId, paypalOrderId)) {
        return boostingLimitResponse()
      }
      return jsonResponse({ eligible: true })
    }
    if (action === 'check-v3-package-eligibility') {
      const packageId = String(body.selectedPackageId ?? '').trim()
      const playerId = String(body.playerId ?? '').trim()
      const paypalOrderId = String(body.paypalOrderId ?? '').trim() || null
      if (body.server !== 'v3' || !isV3LimitedPackage('v3', packageId) || !playerId || playerId.length > 100) {
        return jsonResponse({ error: 'Please provide a valid V3 package and account.' }, 400)
      }
      if (paypalOrderId && !/^[A-Z0-9]+$/i.test(paypalOrderId)) return jsonResponse({ error: 'Invalid PayPal order ID.' }, 400)
      return await checkV3PackageEligibility(context.supabaseAdmin, playerId, packageId, paypalOrderId)
        ? jsonResponse({ eligible: true }) : v3LimitResponse()
    }
    if (action === 'create') {
      const server = parseServer(body.server)
      if (server === 'v2') return mergedServerResponse()
      const selectedPackageId = String(body.selectedPackageId ?? '').trim()
      const v3StarterGearSelection = server === 'v3' && selectedPackageId === 'v3-starter-50' && body.v3StarterGearSelection === true
      const referenceId = server === 'v3'
        ? (v3StarterGearSelection ? V3_STARTER_GEAR_REFERENCE : selectedPackageId)
        : `PLAYCROWS_${server.toUpperCase()}_SUPPORT`
      const packageQuantity = Number(body.packageQuantity)
      const promoCode = String(body.promoCode ?? '').trim().toUpperCase()
      const playerId = String(body.playerId ?? '').trim()
      const username = String(body.username ?? '').trim()

      if (!server) return jsonResponse({ error: 'Please select a valid PlayCrows server.' }, 400)
      if (isRetiredMonthlyPackage(selectedPackageId)) return jsonResponse({ error: 'This monthly package is no longer available. Please refresh the shop.', code: 'PACKAGE_RETIRED' }, 410)
      const packageDefinition = GIFT_PACKAGES_BY_SERVER[server][selectedPackageId]
      if (!Object.hasOwn(GIFT_PACKAGES_BY_SERVER[server], selectedPackageId)) return jsonResponse({ error: 'Invalid support package.' }, 400)
      if (!Number.isInteger(packageQuantity) || packageQuantity < 1 || packageQuantity > MAX_PACKAGE_QUANTITY) {
        return jsonResponse({ error: 'Invalid package quantity.' }, 400)
      }
      if (!playerId || !username) return jsonResponse({ error: 'Player information is incomplete.' }, 400)
      if (playerId.length > 100 || username.length > 100) return jsonResponse({ error: 'Player information is too long.' }, 400)

      if (isV1Boosting(server, selectedPackageId)) {
        if (packageQuantity !== 1) return boostingLimitResponse('Each V1 Boosting package is limited to quantity 1 and one purchase per account.')
        if (!await checkBoostingEligibility(context.supabaseAdmin, playerId, selectedPackageId)) return boostingLimitResponse()
      }


      if (server === 'v3') {
        // Keep the full player and character identifiers intact in PayPal metadata.
        if (/[|\x00-\x1f\x7f]/.test(playerId + username) || playerId.length + username.length + 7 > 127) {
          return jsonResponse({ error: 'Player information is invalid or too long for PayPal.' }, 400)
        }
        if (isV3LimitedPackage(server, selectedPackageId)) {
          if (packageQuantity !== 1) return v3LimitResponse('This PlayCrows V3 package is limited to quantity 1 and one purchase per account.')
          if (!await checkV3PackageEligibility(context.supabaseAdmin, playerId, selectedPackageId)) return v3LimitResponse()
        }
      }

      const welcomeApplied = promoCode === V3_WELCOME_CODE
      if (welcomeApplied && server !== 'v3') return jsonResponse({ error: 'V3WELCOME10 is available for PlayCrows V3 only.' }, 400)
      if (welcomeApplied && !isV3WelcomeActive(Date.now())) return welcomePriceChangedResponse()
      const fullAmount = calculateAmount(server, packageDefinition, packageQuantity, welcomeApplied ? '' : promoCode)
      const accessToken = await getPayPalAccessToken(server)
      const orderTime = Date.now()
      if (welcomeApplied && !isV3WelcomeActive(orderTime)) return welcomePriceChangedResponse()
      const discountPercent = welcomeApplied ? V3_WELCOME_PERCENT : 0
      const amount = roundMoney(fullAmount * (100 - discountPercent) / 100)
      const requestId = `pc-create-${crypto.randomUUID()}`

      const response = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'PayPal-Request-Id': requestId,
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          application_context: {
            brand_name: 'PlayCrows',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
          },
          purchase_units: [
            {
              reference_id: referenceId,
              custom_id: buildCustomId(server, playerId, username),
              description: `${packageDefinition.title} ×${packageQuantity} | PlayCrows ${server.toUpperCase()}`.slice(0, 127),
              invoice_id: `PC-${discountPercent ? 'V3-WELCOME' : server.toUpperCase()}-${orderTime}-${crypto.randomUUID().slice(0, 8)}`,
              amount: {
                currency_code: 'USD',
                value: amount.toFixed(2),
              },
            },
          ],
        }),
      })

      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload?.id) {
        console.error('PayPal create order error:', payload)
        return jsonResponse({ error: 'PayPal could not create the order. Please try again.' }, 502)
      }

      return jsonResponse({
        orderId: String(payload.id),
        status: String(payload.status ?? 'CREATED'),
        amount: amount.toFixed(2),
        currency: 'USD',
        ...(server === 'v3' ? { discountPercent } : {}),
      })
    }

    if (action === 'capture') {
      const server = parseServer(body.server)
      if (!server) return jsonResponse({ error: 'Please select a valid PlayCrows server.' }, 400)
      const orderId = String(body.orderId ?? '').trim()
      const promoCode = String(body.promoCode ?? '').trim().toUpperCase()
      if (!/^[A-Z0-9]+$/i.test(orderId)) return jsonResponse({ error: 'Invalid PayPal order ID.' }, 400)

      // Do not capture a discounted checkout after the advertised deadline.
      // This check happens before PayPal is asked to charge the buyer.
      if (promoCode && !(server === 'v3' && promoCode === V3_WELCOME_CODE)) {
        if (server === 'v3' || promoCode !== EARLY_PROMO_CODE) {
          return jsonResponse({ error: 'Invalid redeem code.' }, 400)
        }
        if (Date.now() >= EARLY_PROMO_END_TIMESTAMP) {
          return jsonResponse({ error: 'The WEEKEND10 promotion has expired. Please create a new order at the regular price.' }, 409)
        }
      }

      const accessToken = await getPayPalAccessToken(server)
      const orderResponse = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const order = await orderResponse.json().catch(() => null)
      if (!orderResponse.ok || !order?.id || String(order.id) !== orderId) {
        return jsonResponse({ error: 'Unable to verify the PayPal order before payment.' }, 502)
      }
      const trusted = trustedPayPalPackage(order, server)
      const existingCapture = order.purchase_units[0]?.payments?.captures?.find((item: any) => item?.status === 'COMPLETED')
      if (order.status === 'COMPLETED' && existingCapture?.id) {
        if (server === 'v3' &&
            (existingCapture.amount?.currency_code !== 'USD' || Number(existingCapture.amount?.value) !== trusted.amount)) {
          return jsonResponse({ error: 'The captured PayPal amount could not be confirmed. Contact support before paying again.' }, 409)
        }
        return jsonResponse({ orderId, captureId: String(existingCapture.id), status: 'COMPLETED',
          amount: existingCapture.amount?.value ?? null, currency: existingCapture.amount?.currency_code ?? null,
          ...(server === 'v3' ? { discountPercent: trusted.discountPercent } : {}) })
      }
      // Existing captures can be returned above. Maintenance stops any new charge.
      if (underMaintenance) return maintenanceResponse()
      // Already charged V2 orders remain recoverable, but never start a new charge.
      if (server === 'v2') return mergedServerResponse()
      if (isRetiredMonthlyPackage(trusted.packageId)) return jsonResponse({ error: 'This monthly package is no longer available. Please create a current package order.', code: 'PACKAGE_RETIRED' }, 410)
      if (isV1Boosting(server, trusted.packageId)) {
        if (trusted.quantity !== 1) return boostingLimitResponse('Each V1 Boosting package is limited to quantity 1 and one purchase per account. Please create a new order.')
        const { error } = await context.supabaseAdmin.rpc('reserve_v1_boosting_paypal', {
          p_player_id: trusted.playerId, p_package_id: trusted.packageId, p_paypal_order_id: orderId,
        })
        if (error?.message?.includes('V1_BOOSTING_LIMIT')) return boostingLimitResponse()
        if (error) return jsonResponse({ error: 'Unable to reserve this package. No payment was requested. Please contact support.' }, 503)
      }
      if (server === 'v3' && order.status !== 'APPROVED') {
        return jsonResponse({ error: 'Approve the PayPal order before completing payment.' }, 409)
      }
      if (server === 'v3' && promoCode === V3_WELCOME_CODE && trusted.discountPercent === 0) {
        return jsonResponse({ error: 'Create a new PayPal order with V3WELCOME10 before completing payment.' }, 409)
      }
      if (server === 'v3' && trusted.discountPercent > 0 && !isV3WelcomeActive(Date.now())) {
        return welcomePriceChangedResponse()
      }
      if (isV3LimitedPackage(server, trusted.packageId)) {
        if (trusted.quantity !== 1) return v3LimitResponse('This PlayCrows V3 package is limited to quantity 1 and one purchase per account.')
        const { error } = await context.supabaseAdmin.rpc('reserve_v3_shop_package_paypal', {
          p_player_id: trusted.playerId, p_package_id: trusted.packageId, p_paypal_order_id: orderId,
        })
        if (error?.message?.includes('V3_PACKAGE_LIMIT')) return v3LimitResponse()
        if (error) return jsonResponse({ error: 'Unable to reserve this package. No payment was requested. Please contact support.' }, 503)
      }
      // The database hold precedes the charge. Keep it on ambiguous provider/network
      // failures: the same order can retry, while another order cannot double-charge.
      const response = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'PayPal-Request-Id': `pc-capture-${orderId}`.slice(0, 108),
          Prefer: 'return=representation',
        },
        body: '{}',
      })

      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        console.error('PayPal capture order error:', payload)
        return jsonResponse({ error: 'PayPal could not confirm the payment. Please try again.' }, 502)
      }

      const capture = payload?.purchase_units?.[0]?.payments?.captures?.[0]
      if (payload?.status !== 'COMPLETED' || !capture?.id || capture?.status !== 'COMPLETED') {
        console.error('Unexpected PayPal capture response:', payload)
        return jsonResponse({ error: 'PayPal payment is not completed.' }, 409)
      }

      if (server === 'v3' && (capture.amount?.currency_code !== 'USD' || Number(capture.amount?.value) !== trusted.amount)) {
        return jsonResponse({ error: 'The captured PayPal amount could not be confirmed. Contact support before paying again.' }, 409)
      }
      return jsonResponse({
        orderId,
        captureId: String(capture.id),
        status: 'COMPLETED',
        amount: capture.amount?.value ?? null,
        currency: capture.amount?.currency_code ?? null,
        ...(server === 'v3' ? { discountPercent: trusted.discountPercent } : {}),
      })
    }

    return jsonResponse({ error: 'Invalid PayPal action.' }, 400)
  } catch (error) {
    console.error('PayPal checkout function error:', error)
    return jsonResponse(
      { error: error instanceof Error ? error.message : 'PayPal checkout failed.' },
      500
    )
  }
    }
  ),
}
