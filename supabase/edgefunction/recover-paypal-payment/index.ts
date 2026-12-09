import { createClient } from 'npm:@supabase/supabase-js@^2'

// Keep these rules synchronized with the Boosting migration and giftPackageData.ts.
// Cumulative credit is not a payment amount or an event-selection entitlement.
function getCumulativeCreditUsd(server: PlayCrowsServer, packageId: string, packageAmount: number, quantity: number, eventTime?: number) {
  const isBoosting = ['boosting-50', 'boosting-200', 'boosting-500', 'boosting-1000'].includes(packageId)
  // Full listed value determines credit; the database trigger independently enforces it.
  // An explicit server/provider timestamp is required so historical fallbacks stay unchanged.
  const eventActive = server === 'v1' && eventTime !== undefined &&
    eventTime >= Date.parse('2026-12-06T04:00:00.000Z') && eventTime < Date.parse('2026-12-07T04:00:00.000Z')
  return Math.round(packageAmount * quantity * (eventActive ? 4 : server === 'v2' && isBoosting ? 2 : 1) * 100) / 100
}

function getBoostingBonusRewards(packageId: string, quantity: number): Array<{ name: string; quantity: number }> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) return []
  if (packageId === 'boosting-500') return [
    { name: 'Golden Necklace Insignia (Attributed)', quantity: 4 * quantity },
    { name: 'Golden Ring Insignia (Attribution)', quantity: 4 * quantity },
  ]
  if (packageId !== 'boosting-1000') return []
  return [
    "Gaspard's Savage Greatsword (Bound)",
    "Theophil's Creed Spear (Bound)",
    "Brandt's Domination Twin Sword (Bound)",
    "Alyn's Illusion Longbow (Bound)",
    "Johannes' Motive Scepter (Bound)",
    "Ludwig's Straight Sword of Justice (Bound)",
    "Clemens' Freedom Dagger (Bound)",
    "Zenesia's Ruling Segum (Attributed)",
    "Eleanor's Ambition Staff (Bound)",
  ].map(name => ({ name, quantity }))
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface GiftPackageDefinition { title: string; amount: number; previousTitle?: string }

// Recovery also retains retired packages to fulfill payments already completed.
// Active checkout and donation submission do not accept the August packages.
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
  'august-supply-50': { title: 'AUGUST SUPPLY PACKAGE', amount: 50 },
  'august-supply-100': { title: 'AUGUST SUPPLY PACKAGE', amount: 100 },
  'august-supply-500': { title: 'AUGUST SUPPLY PACKAGE', amount: 500 },
  'august-supply-1000': { title: 'AUGUST SUPPLY PACKAGE', amount: 1000 },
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
// Keep synchronized with src/promo.ts, paypal-checkout and submit-donation.
const EARLY_PROMO_END_TIMESTAMP = Date.parse('2026-09-27T16:00:00.000Z')

function jsonResponse(body: unknown, status = 200) { return Response.json(body, { status, headers: CORS_HEADERS }) }
function getPayPalBaseUrl() { return Deno.env.get('PAYPAL_ENV')?.toLowerCase() === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com' }
function getPayPalCredentials(server: PlayCrowsServer) {
  // V3 uses the same merchant credentials as V1. Order metadata still uses the shop server.
  const merchant = server === 'v3' ? 'v1' : server
  const suffix = merchant.toUpperCase()
  const clientId = Deno.env.get(`PAYPAL_CLIENT_ID_${suffix}`) || Deno.env.get('PAYPAL_CLIENT_ID')
  const clientSecret = Deno.env.get(`PAYPAL_CLIENT_SECRET_${suffix}`) || Deno.env.get('PAYPAL_CLIENT_SECRET')
  if (!clientId || !clientSecret) throw new Error('PayPal server credentials are not configured.')
  return { clientId, clientSecret }
}
async function getPayPalAccessToken(server: PlayCrowsServer) {
  const { clientId, clientSecret } = getPayPalCredentials(server)
  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: 'POST', headers: { Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials',
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.access_token) throw new Error('Unable to authenticate with PayPal.')
  return String(payload.access_token)
}
async function paypalGet(server: PlayCrowsServer, path: string) {
  const token = await getPayPalAccessToken(server)
  const response = await fetch(`${getPayPalBaseUrl()}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  const payload = await response.json().catch(() => null)
  return { response, payload }
}
function parseCustomId(customId: unknown): { server: PlayCrowsServer; playerId: string; username: string } | null {
  if (typeof customId !== 'string') return null
  const parts = customId.split('|')
  if (parts.length < 4 || parts[0] !== 'PC') return null

  // Current layout: PC|PLAYER_ID|V1|CHARACTER
  const currentServer = parts[2]?.toLowerCase()
  if (currentServer === 'v1' || currentServer === 'v2' || currentServer === 'v3') {
    const playerId = parts[1]?.trim()
    const username = parts.slice(3).join('|').trim()
    if (!playerId || !username) return null
    return { server: currentServer, playerId, username }
  }

  // Backward compatibility for payments created before the webhook-field fix:
  // PC|V1|PLAYER_ID|CHARACTER
  const legacyServer = parts[1]?.toLowerCase()
  if (legacyServer === 'v1' || legacyServer === 'v2') {
    const playerId = parts[2]?.trim()
    const username = parts.slice(3).join('|').trim()
    if (!playerId || !username) return null
    return { server: legacyServer, playerId, username }
  }

  return null
}
function parseDescription(description: unknown) {
  if (typeof description !== 'string') return null
  const match = description.match(/^(.*?)\s+×(\d+)\s+\|\s+PlayCrows\s+(V1|V2|V3)$/i)
  if (!match) return null
  return { title: match[1].trim(), quantity: Number(match[2]), server: match[3].toLowerCase() as PlayCrowsServer }
}
function isV3LimitedPackage(server: string, packageId: string) {
  return server === 'v3' && (packageId === 'v3-starter-50' || packageId === 'v3-progression-200')
}

function inferPackage(server: PlayCrowsServer, title: string, quantity: number, totalPaid: number, referenceId?: unknown, invoiceId?: unknown) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) return null
  if (server === 'v3') {
    const packageId = referenceId === V3_STARTER_GEAR_REFERENCE ? 'v3-starter-50' : referenceId
    if (typeof packageId !== 'string' || !Object.hasOwn(V3_GIFT_PACKAGES, packageId)) return null
    const item = V3_GIFT_PACKAGES[packageId]
    const discountPercent = getV3PaidDiscount(item.amount * quantity, totalPaid, invoiceId)
    if ((item.title !== title && item.previousTitle !== title) || discountPercent === null ||
        (isV3LimitedPackage(server, packageId) && quantity !== 1)) return null
    return { id: packageId, ...item, promoCode: discountPercent > 0 ? V3_WELCOME_CODE : null, discountPercent }
  }
  const unitPaid = Math.round((totalPaid / quantity) * 100) / 100
  const catalog = Object.entries(GIFT_PACKAGES_BY_SERVER[server]).filter(([, item]) => item.title.toLowerCase() === title.toLowerCase())
  const regular = catalog.filter(([, item]) => Math.abs(item.amount - unitPaid) < 0.001)
  if (regular.length === 1) return { id: regular[0][0], ...regular[0][1], promoCode: null as string | null, discountPercent: 0 }
  const discounted = catalog.filter(([, item]) => Math.abs(Math.round(item.amount * (1 - EARLY_PROMO_DISCOUNT_PERCENT / 100) * 100) / 100 - unitPaid) < 0.001)
  if (discounted.length === 1) return {
    id: discounted[0][0],
    ...discounted[0][1],
    promoCode: EARLY_PROMO_CODE,
    discountPercent: EARLY_PROMO_DISCOUNT_PERCENT,
  }
  return null
}
async function resolveOrder(inputId: string, server: PlayCrowsServer) {
  const orderAttempt = await paypalGet(server, `/v2/checkout/orders/${encodeURIComponent(inputId)}`)
  if (orderAttempt.response.ok && orderAttempt.payload?.id) return orderAttempt.payload
  const captureAttempt = await paypalGet(server, `/v2/payments/captures/${encodeURIComponent(inputId)}`)
  if (!captureAttempt.response.ok || !captureAttempt.payload?.id) return null
  const orderId = captureAttempt.payload?.supplementary_data?.related_ids?.order_id
  if (!orderId) return null
  const order = await paypalGet(server, `/v2/checkout/orders/${encodeURIComponent(String(orderId))}`)
  return order.response.ok ? order.payload : null
}

export default {
  async fetch(request: Request) {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405)
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !anonKey || !serviceRoleKey) return jsonResponse({ error: 'Supabase environment is not configured.' }, 500)
    const authorization = request.headers.get('authorization')
    if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Unauthorized.' }, 401)
    const accessToken = authorization.slice(7).trim()
    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${accessToken}` } }, auth: { persistSession: false, autoRefreshToken: false } })
    const { data: { user }, error: userError } = await authClient.auth.getUser(accessToken)
    if (userError || !user) return jsonResponse({ error: 'Unauthorized.' }, 401)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: adminUser } = await adminClient.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle()
    if (!adminUser) return jsonResponse({ error: 'Administrator access required.' }, 403)
    let body: Record<string, unknown>
    try { body = await request.json() } catch { return jsonResponse({ error: 'Invalid JSON request.' }, 400) }
    const inputId = String(body.paypalId ?? '').trim().toUpperCase()
    const requestedServer = String(body.server ?? '').trim().toLowerCase()
    if (!/^[A-Z0-9]+$/.test(inputId)) return jsonResponse({ error: 'Enter a valid PayPal Order or Capture ID.' }, 400)
    if (requestedServer !== 'v1' && requestedServer !== 'v2' && requestedServer !== 'v3') return jsonResponse({ error: 'Select the server used for this PayPal payment.' }, 400)
    const server = requestedServer as PlayCrowsServer
    try {
      const order = await resolveOrder(inputId, server)
      if (!order?.id) return jsonResponse({ error: 'PayPal could not find that Order/Capture ID for the selected server account.' }, 404)
      if (order.status !== 'COMPLETED') return jsonResponse({ error: `PayPal order is ${String(order.status ?? 'not completed')}. Only completed payments can be recovered.` }, 409)
      if (server === 'v3' && order.purchase_units?.length !== 1) {
        return jsonResponse({ error: 'The PayPal payment does not match a single V3 order.' }, 422)
      }
      const unit = order.purchase_units?.[0]
      const captures = Array.isArray(unit?.payments?.captures) ? unit.payments.captures : []
      const capture = captures.find((item: any) => item?.status === 'COMPLETED')
      if (!capture?.id) return jsonResponse({ error: 'No completed PayPal capture was found on this order.' }, 409)
      const custom = parseCustomId(unit?.custom_id); const description = parseDescription(unit?.description)
      if (!custom || !description) return jsonResponse({ error: 'This PayPal payment does not contain enough PlayCrows checkout metadata to recover automatically.' }, 422)
      if (custom.server !== server || description.server !== server) return jsonResponse({ error: `This payment belongs to PlayCrows ${custom.server.toUpperCase()}, not ${server.toUpperCase()}.` }, 409)
      const currency = String(capture.amount?.currency_code ?? ''); const totalPaid = Number(capture.amount?.value)
      if (currency !== 'USD' || !Number.isFinite(totalPaid) || totalPaid <= 0) return jsonResponse({ error: 'The PayPal capture amount/currency could not be verified.' }, 422)
      if (server === 'v3' && (unit?.amount?.currency_code !== 'USD' || Number(unit?.amount?.value) !== totalPaid)) {
        return jsonResponse({ error: 'The PayPal capture amount does not match the V3 order.' }, 422)
      }
      const recoveredPackage = inferPackage(server, description.title, description.quantity, totalPaid, unit?.reference_id, unit?.invoice_id)
      if (!recoveredPackage) return jsonResponse({ error: `The paid amount (${currency} ${totalPaid.toFixed(2)}) and PayPal description (${description.title} ×${description.quantity}) do not map uniquely to the current package catalog.` }, 422)
      // A payment captured during the promotion can be recovered after it ends.
      // Use PayPal's capture timestamp rather than the recovery request time.
      if (recoveredPackage.promoCode === EARLY_PROMO_CODE) {
        const captureTime = Date.parse(String(capture.create_time ?? capture.update_time ?? ''))
        if (!Number.isFinite(captureTime) || captureTime >= EARLY_PROMO_END_TIMESTAMP) {
          return jsonResponse({ error: 'The WEEKEND10 promotion had already ended when this PayPal payment was completed.' }, 422)
        }
      }
      const { data: existing } = await adminClient.from('donations').select('id, reference_code').or(`paypal_order_id.eq.${order.id},paypal_capture_id.eq.${capture.id},paypal_transaction_id.eq.${capture.id}`).limit(1).maybeSingle()
      if (existing) return jsonResponse({ error: `This PayPal payment is already recorded as ${existing.reference_code}.`, duplicate: true, donationId: existing.id, referenceCode: existing.reference_code }, 409)
      // Preserve the provider's original capture time so payments completed before
      // the V1 limit took effect can be recorded without rewriting old purchases.
      const captureTimestamp = Date.parse(String(capture.create_time ?? capture.update_time ?? ''))
      if (!Number.isFinite(captureTimestamp)) return jsonResponse({ error: 'PayPal capture time is missing; contact support to reconcile this payment.' }, 422)
      const verifiedAt = new Date(captureTimestamp).toISOString()
      const payerEmail = typeof order.payer?.email_address === 'string' ? order.payer.email_address : null
      const { data: donation, error: insertError } = await adminClient.from('donations').insert({
        server, player_id: custom.playerId, username: custom.username, currency: 'USD', amount: totalPaid,
        selected_package_amount: recoveredPackage.amount, selected_package_id: recoveredPackage.id, selected_package_title: recoveredPackage.title,
        cumulative_credit_usd: getCumulativeCreditUsd(server, recoveredPackage.id, recoveredPackage.amount, description.quantity, captureTimestamp),
        boosting_bonus_rewards: getBoostingBonusRewards(recoveredPackage.id, description.quantity),
        v3_starter_gear_selection: server === 'v3' && unit?.reference_id === V3_STARTER_GEAR_REFERENCE,
        package_quantity: description.quantity, additional_notes: 'Recovered from a completed PayPal checkout after the customer closed the Donation Center before final submission.',
        payment_method: 'paypal', paypal_order_id: String(order.id), paypal_capture_id: String(capture.id), paypal_payment_status: 'COMPLETED',
        paypal_payer_email: payerEmail, paypal_transaction_id: String(capture.id), payment_verified_at: verifiedAt, promo_code: recoveredPackage.promoCode, discount_percent: recoveredPackage.discountPercent,
        status: 'pending', admin_notes: `Recovered from PayPal by ${user.email ?? user.id}. Original PayPal ID entered: ${inputId}.`,
      }).select('id, reference_code, created_at, server, player_id, username, selected_package_id, selected_package_title, v3_starter_gear_selection, package_quantity, cumulative_credit_usd, boosting_bonus_rewards, amount, currency, paypal_order_id, paypal_capture_id, payment_verified_at, event_bonus_name, event_bonus_eligible, october_bonus_name, october_bonus_eligible, october_verified_total_usd, december_bonus_name, december_bonus_eligible, december_verified_total_usd, december_bonus_reserved_at, december_bonus_delivered_at').single()
      if (insertError || !donation) {
        console.error('Recovered PayPal donation insert error:', insertError)
        if (insertError?.message?.includes('V1_BOOSTING_LIMIT')) return jsonResponse({
          error: 'This V1 Boosting tier is already purchased or awaiting payment review. The payment needs support reconciliation; do not ask the customer to pay again.',
          code: 'V1_BOOSTING_LIMIT',
        }, 409)
        if (insertError?.message?.includes('V3_PACKAGE_LIMIT')) return jsonResponse({
          error: 'This V3 package is already purchased or awaiting payment review. The payment needs support reconciliation; do not ask the customer to pay again.',
          code: 'V3_PACKAGE_LIMIT',
        }, 409)
        if (insertError?.code === '23505') return jsonResponse({ error: 'This PayPal payment has already been recorded.' }, 409)
        return jsonResponse({ error: 'PayPal was verified, but the recovered donation record could not be created.' }, 500)
      }
      return jsonResponse({ success: true, message: `Recovered ${donation.reference_code} from PayPal.`, donation })
    } catch (error) {
      console.error('Recover PayPal payment error:', error)
      return jsonResponse({ error: error instanceof Error ? error.message : 'Unable to recover PayPal payment.' }, 500)
    }
  },
}
