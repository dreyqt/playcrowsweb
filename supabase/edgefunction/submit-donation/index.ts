import { withSupabase } from 'npm:@supabase/server@^1'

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

const MAX_RECEIPT_SIZE = 5 * 1024 * 1024
const MAX_PACKAGE_QUANTITY = 999
const MAX_ADDITIONAL_NOTES_LENGTH = 1000

const ALLOWED_RECEIPT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
])

const ALLOWED_CURRENCIES = new Set([
  'USD',
  'PHP',
  'GBP',
])

const ALLOWED_PAYMENT_METHODS = new Set([
  'paypal',
  'paddle',
  'gcash',
  'wise',
  'bybit',
])

const FILE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}



const DEFAULT_ADMIN_DASHBOARD_URL = 'https://playcrowsweb.vercel.app/admin'

type DonationEventBonusSelection = {
  eventNumber: string
  title: string
  quantity: number
  rewards: string[]
}

function formatDiscordMoney(currency: string, amount: number) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount}`
  }
}

function sanitizeDiscordFilename(name: string, extension: string) {
  const safe = name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120)

  return safe || `receipt.${extension}`
}

async function sendDiscordDonationNotification(options: {
  webhookUrl: string
  adminDashboardUrl: string
  donation: {
    referenceCode: string
    createdAt: string
    eventBonusName: string | null
    eventBonusEligible: boolean | null
    octoberBonusName: string | null
    octoberBonusEligible: boolean | null
    octoberVerifiedTotalUsd: number | null
    decemberBonusEligible?: boolean | null
    decemberVerifiedTotalUsd?: number | null
    cumulativeCreditUsd?: number | null
  }
  server: PlayCrowsServer
  playerId: string
  username: string
  currency: string
  finalAmount: number
  selectedPackageId: string
  selectedPackageTitle: string
  selectedPackageAmount: number
  packageQuantity: number
  paymentMethod: string
  additionalNotes: string
  eventBonusSelections: DonationEventBonusSelection[]
  receipt: File | null
  receiptExtension: string | null
}) {
  const {
    webhookUrl,
    adminDashboardUrl,
    donation,
    server,
    playerId,
    username,
    currency,
    finalAmount,
    selectedPackageId,
    selectedPackageTitle,
    selectedPackageAmount,
    packageQuantity,
    paymentMethod,
    additionalNotes,
    eventBonusSelections,
    receipt,
    receiptExtension,
  } = options

  const category = server === 'v3' ? 'V3 Gift Pack' : selectedPackageId.startsWith('currency-')
    ? 'Currency'
    : selectedPackageId.startsWith('august-supply-')
      ? 'August Supply Package'
      : selectedPackageId.startsWith('september-supply-')
        ? 'September Supply Package'
        : selectedPackageId.startsWith('october-supply-')
          ? 'October Package'
          : selectedPackageId.startsWith('november-supply-')
            ? 'November Package'
            : selectedPackageId.startsWith('december-supply-')
              ? 'December Package'
            : selectedPackageId.startsWith('boosting-')
              ? 'Boosting Package'
              : 'Support Package'

  const receiptFilename = receipt && receiptExtension
    ? sanitizeDiscordFilename(receipt.name, receiptExtension)
    : null

  const isImageReceipt = Boolean(receipt && new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
  ]).has(receipt.type))

  const embed: Record<string, unknown> = {
    title: '🔔 New Donation Submission',
    url: adminDashboardUrl,
    color: 0x66d4ff,
    fields: [
      {
        name: 'Reference',
        value: `\`${donation.referenceCode}\``,
        inline: true,
      },
      {
        name: 'Status',
        value: paymentMethod === 'paddle' || paymentMethod === 'paypal' ? '✅ Paid · 🟡 Pending Fulfillment' : '🟡 Pending',
        inline: true,
      },
      {
        name: 'Server',
        value: `**PlayCrows ${server.toUpperCase()}**`,
        inline: true,
      },
      {
        name: 'Player',
        value: `**${username}**\nID: \`${playerId}\``,
        inline: false,
      },
      {
        name: 'Package',
        value:
          `**${selectedPackageTitle}**\n` +
          `${category} • $${selectedPackageAmount.toLocaleString()} × ${packageQuantity}`,
        inline: false,
      },
      {
        name: 'Total Paid',
        value: `**${formatDiscordMoney(currency, finalAmount)}**`,
        inline: true,
      },
      {
        name: 'Payment Method',
        value: paymentMethod.toUpperCase(),
        inline: true,
      },
      {
        name: 'Additional Notes',
        value: additionalNotes || 'None',
        inline: false,
      },
    ],
    footer: {
      text: `PlayCrows ${server.toUpperCase()} Donation Center • Click the title to open Admin Dashboard`,
    },
    timestamp: donation.createdAt,
  }

  if (donation.cumulativeCreditUsd != null || selectedPackageId.startsWith('boosting-')) {
    const credit = donation.cumulativeCreditUsd ?? getCumulativeCreditUsd(server, selectedPackageId, selectedPackageAmount, packageQuantity)
    ;(embed.fields as Array<Record<string, unknown>>).push({
      name: 'Cumulative Credit (USD)',
      value: `${formatDiscordMoney('USD', credit)}${server === 'v2' && selectedPackageId.startsWith('boosting-') ? ' · V2 2× Boosting value' : ''}\nCredited after payment verification.`,
      inline: false,
    })
    const bonusRewards = getBoostingBonusRewards(selectedPackageId, packageQuantity)
    if (bonusRewards.length > 0) {
      ;(embed.fields as Array<Record<string, unknown>>).push({
        name: '🎁 Boosting Package Bonus',
        value: bonusRewards.map(reward => `${reward.name} ×${reward.quantity.toLocaleString()}`).join('\n') +
          '\nAll listed items included. Grant after payment verification; quantities above cover this entire order.',
        inline: false,
      })
    }
  }

  if (eventBonusSelections.length > 0) {
    ;(embed.fields as Array<Record<string, unknown>>).push({
      name: '🎁 $100 Event Bonus Selections',
      value: eventBonusSelections
        .map(selection => `**EVENT${selection.eventNumber} ×${selection.quantity}** — ${selection.title}`)
        .join('\n') + '\nFull reward item lists are saved in the Admin Dashboard.',
      inline: false,
    })
  }

  if (isImageReceipt && receiptFilename) {
    embed.image = {
      url: `attachment://${receiptFilename}`,
    }
  }

  if (selectedPackageId.startsWith('december-supply-')) {
    ;(embed.fields as Array<Record<string, unknown>>).push({
      name: 'December $1,500 Milestone',
      value: 'Garuda of Eternity Wings · once per player\n' +
        (donation.decemberBonusEligible === true
          ? 'Reserved when this order was saved. Save Review in Admin to refresh eligibility before granting exactly one.'
          : donation.decemberBonusEligible === false
            ? 'No Garuda grant on this order. Check the current reservation in Admin.'
            : 'Payment verification pending. Do not grant Garuda yet.') +
        (donation.decemberVerifiedTotalUsd != null ? '\nVerified December value at last review: ' + formatDiscordMoney('USD', Number(donation.decemberVerifiedTotalUsd)) : ''),
      inline: false,
    })
  }

  const oneTimeEventBonus = selectedPackageId === 'september-supply-500'
    ? 'Rare Monster Weapon Style SET'
    : selectedPackageId === 'september-supply-1000'
      ? 'Epic Monster Weapon Style'
      : null

  if (oneTimeEventBonus) {
    ;(embed.fields as Array<Record<string, unknown>>).push({
      name: '🎁 One-Time Event Bonus',
      value: donation.eventBonusEligible === true
        ? `**${oneTimeEventBonus}**\n✅ Reserved for this verified order. Grant exactly once regardless of package quantity.`
        : donation.eventBonusEligible === false
          ? `**${oneTimeEventBonus}**\n⛔ Already claimed by this Player ID. Do NOT grant this event bonus again.`
          : `**${oneTimeEventBonus}**\n⏳ Payment is not verified yet. Supabase will lock eligibility when verification is saved.`,
      inline: false,
    })
  }



  if (paymentMethod === 'paddle') {
    ;(embed.fields as Array<Record<string, unknown>>).push({
      name: 'Verification',
      value: '✅ Server-verified by Paddle webhook',
      inline: false,
    })
  } else if (paymentMethod === 'paypal') {
    ;(embed.fields as Array<Record<string, unknown>>).push({
      name: 'Verification',
      value: '✅ Server-verified directly with PayPal',
      inline: false,
    })
  }

  const payload: Record<string, unknown> = {
    content: '@here',
    username: 'PlayCrows Donation Center',
    embeds: [embed],
    allowed_mentions: { parse: ['everyone'] },
  }

  let response: Response
  if (receipt && receiptFilename) {
    payload.attachments = [{
      id: 0,
      filename: receiptFilename,
      description: `Payment receipt for ${donation.referenceCode}`,
    }]
    const discordBody = new FormData()
    discordBody.append('payload_json', JSON.stringify(payload))
    discordBody.append('files[0]', receipt, receiptFilename)
    response = await fetch(`${webhookUrl}?wait=true`, { method: 'POST', body: discordBody })
  } else {
    response = await fetch(`${webhookUrl}?wait=true`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new Error(
      `Discord webhook failed (${response.status}): ${errorText}`
    )
  }

  const discordMessage = await response.json().catch(() => null)

  if (
    !discordMessage ||
    typeof discordMessage !== 'object' ||
    !('id' in discordMessage) ||
    typeof discordMessage.id !== 'string'
  ) {
    throw new Error('Discord webhook did not return a message ID.')
  }

  return discordMessage.id
}

interface GiftPackageDefinition {
  title: string
  amount: number
  previousTitle?: string
}

/*
 * Keep this catalog synchronized with src/giftPackageData.ts.
 * The server uses it to prevent clients from changing package prices/titles.
 */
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

// Server catalogs are intentionally separate. V2 begins mirrored from V1, but
// either catalog can now be changed independently without affecting the other.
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
// Keep synchronized with src/promo.ts, paypal-checkout and recover-paypal-payment.
const EARLY_PROMO_END_TIMESTAMP = Date.parse(
  '2026-09-27T16:00:00.000Z'
)

// V1 December 6–7 sale: noon-to-noon GMT+8. Keep historical WEEKEND10
// constants above for verification of previously captured PayPal payments.
const V1_VOUCHER_CODE = 'V1DEC50'
const V1_VOUCHER_DISCOUNT_PERCENT = 50
const V1_VOUCHER_START_TIMESTAMP = Date.parse('2026-12-06T04:00:00.000Z')
const V1_VOUCHER_END_TIMESTAMP = Date.parse('2026-12-07T04:00:00.000Z')

function getV1VoucherError(server: PlayCrowsServer, paymentMethod: string, now = Date.now()): string | null {
  if (server !== 'v1') return 'V1DEC50 is available for PlayCrows V1 only.'
  if (paymentMethod === 'paypal') return 'V1DEC50 is not available with PayPal. Choose another payment method.'
  if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) return 'Invalid payment method.'
  if (now < V1_VOUCHER_START_TIMESTAMP) return 'The V1DEC50 promotion has not started yet.'
  if (now >= V1_VOUCHER_END_TIMESTAMP) return 'The V1DEC50 promotion has expired.'
  return null
}


const CURRENCY_RATES_FROM_USD: Record<string, number> = {
  USD: 1,
  PHP: 65,
  GBP: 0.79,
}

function roundMoney(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

function buildPayPalCustomId(server: PlayCrowsServer, playerId: string, username: string) {
  return `PC|${playerId.trim()}|${server.toUpperCase()}|${username.trim()}`.slice(0, 127)
}

function getPayPalBaseUrl() {
  return Deno.env.get('PAYPAL_ENV')?.toLowerCase() === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com'
}

async function getPayPalAccessToken(server: PlayCrowsServer) {
  // V3 uses the same merchant credentials as V1. Order metadata still uses the shop server.
  const merchant = server === 'v3' ? 'v1' : server
  const suffix = merchant.toUpperCase()
  const clientId = Deno.env.get(`PAYPAL_CLIENT_ID_${suffix}`) || Deno.env.get('PAYPAL_CLIENT_ID')
  const clientSecret = Deno.env.get(`PAYPAL_CLIENT_SECRET_${suffix}`) || Deno.env.get('PAYPAL_CLIENT_SECRET')

  if (!clientId || !clientSecret) {
    throw new Error('PayPal server credentials are not configured.')
  }

  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  })

  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.access_token) {
    console.error('PayPal OAuth verification error:', payload)
    throw new Error('Unable to verify the PayPal payment.')
  }

  return String(payload.access_token)
}

async function verifyPayPalOrder(options: {
  server: PlayCrowsServer
  orderId: string
  captureId: string
  playerId: string
  username: string
  expectedAmountUsd: number
  promoCode: string | null
  selectedPackageId: string
  selectedPackageTitle: string
  packageQuantity: number
}) {
  const { server, orderId, captureId, playerId, username, expectedAmountUsd, promoCode } = options
  const accessToken = await getPayPalAccessToken(server)

  const response = await fetch(
    `${getPayPalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(orderId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )

  const order = await response.json().catch(() => null)
  if (!response.ok || !order) {
    console.error('PayPal order verification error:', order)
    throw new Error('Unable to verify the PayPal order.')
  }

  if (order.status !== 'COMPLETED') {
    throw new Error('The PayPal payment is not completed.')
  }

  const purchaseUnit = order.purchase_units?.[0]
  // A same-price order must not be relabeled as Boosting, December or a retired month (or vice versa).
  // The provider description and final donation must refer to the same package.
  const trustedDescription = String(purchaseUnit?.description ?? '').match(/^(.*?)\s+×(\d+)\s+\|\s+PlayCrows\s+(V1|V2|V3)$/i)
  const needsPackageVerification = server === 'v3' || server === 'v1' && (options.selectedPackageId.startsWith('boosting-') ||
    options.selectedPackageId.startsWith('december-supply-') || isRetiredMonthlyPackage(options.selectedPackageId) ||
    ['BOOSTING PACKAGE', 'DECEMBER PACKAGE', 'NOVEMBER PACKAGE', 'OCTOBER PACKAGE', 'SEPTEMBER SUPPLY PACKAGE'].includes(trustedDescription?.[1].trim().toUpperCase() ?? ''))
  const v3StarterGearSelection = server === 'v3' && options.selectedPackageId === 'v3-starter-50' &&
    purchaseUnit?.reference_id === V3_STARTER_GEAR_REFERENCE
  if (server === 'v3' && purchaseUnit?.reference_id !== options.selectedPackageId && !v3StarterGearSelection) {
    throw new Error('The PayPal payment does not match the selected V3 package.')
  }
  const previousTitle = server === 'v3' ? V3_GIFT_PACKAGES[options.selectedPackageId]?.previousTitle : undefined
  if (needsPackageVerification && (order.purchase_units?.length !== 1 || !trustedDescription ||
    (trustedDescription[1].trim() !== options.selectedPackageTitle && trustedDescription[1].trim() !== previousTitle) ||
    Number(trustedDescription[2]) !== options.packageQuantity || trustedDescription[3].toLowerCase() !== server)) {
    throw new Error('The PayPal payment does not match the selected package and quantity.')
  }
  const capture = purchaseUnit?.payments?.captures?.find(
    (item: any) => item?.id === captureId
  )

  if (!capture || capture.status !== 'COMPLETED') {
    throw new Error('The PayPal capture could not be verified.')
  }

  if (promoCode === EARLY_PROMO_CODE) {
    const captureTime = Date.parse(String(capture.create_time ?? capture.update_time ?? ''))
    if (!Number.isFinite(captureTime) || captureTime >= EARLY_PROMO_END_TIMESTAMP) {
      throw new Error('The WEEKEND10 promotion had already ended when this PayPal payment was completed.')
    }
  }

  const customId = String(purchaseUnit?.custom_id ?? '')
  // Accept both layouts so checkouts created before this fix can still be submitted:
  // old: PC|V1|PLAYER_ID|CHARACTER
  // new: PC|PLAYER_ID|V1|CHARACTER (compatible with the PayPal Discord monitor)
  const legacyDualServerCustomId = `PC|${server.toUpperCase()}|${playerId.trim()}|${username.trim()}`.slice(0, 127)
  if (customId !== buildPayPalCustomId(server, playerId, username) &&
      (server === 'v3' || customId !== legacyDualServerCustomId)) {
    throw new Error('The PayPal payment does not match this PlayCrows account.')
  }

  const paidCurrency = String(capture.amount?.currency_code ?? '')
  const paidAmount = Number(capture.amount?.value)

  if (paidCurrency !== 'USD' || !Number.isFinite(paidAmount)) {
    throw new Error('The PayPal payment currency is invalid.')
  }

  const welcomeDiscount = server === 'v3'
    ? getV3PaidDiscount(expectedAmountUsd, paidAmount, purchaseUnit.invoice_id) : 0
  if (welcomeDiscount === null || (server === 'v3'
    ? purchaseUnit.amount?.currency_code !== 'USD' || Number(purchaseUnit.amount?.value) !== paidAmount
    : Math.abs(paidAmount - expectedAmountUsd) > 0.001)) {
    throw new Error('The PayPal payment amount does not match the selected package.')
  }

  return {
    paidAmount,
    welcomeDiscount,
    v3StarterGearSelection,
    verifiedAt: (() => {
      const timestamp = Date.parse(String(capture.create_time ?? capture.update_time ?? ''))
      if (!Number.isFinite(timestamp)) throw new Error('The PayPal payment verification time is missing.')
      return new Date(timestamp).toISOString()
    })(),
    payerEmail:
      typeof order.payer?.email_address === 'string'
        ? order.payer.email_address
        : null,
  }
}

function getText(formData: FormData, field: string): string {
  const value = formData.get(field)
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeEventNumber(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!/^\d+$/.test(raw)) return null
  const number = Number(raw)
  if (!Number.isInteger(number) || number <= 0) return null
  return String(number).padStart(3, '0')
}

function parseEventBonusSelectionCounts(raw: string): Record<string, number> | null {
  if (!raw) return {}

  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null

    const normalized: Record<string, number> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const eventNumber = normalizeEventNumber(key)
      const quantity = Number(value)
      if (!eventNumber || !Number.isInteger(quantity) || quantity < 0) return null
      if (quantity > 0) normalized[eventNumber] = quantity
    }
    return normalized
  } catch {
    return null
  }
}

function errorResponse(message: string, status = 400) {
  return Response.json(
    { success: false, error: message },
    { status }
  )
}

function boostingLimitResponse(message = 'Each V1 Boosting package can be purchased only once per account. This tier is already purchased or awaiting payment review.') {
  return Response.json({ success: false, error: message, code: 'V1_BOOSTING_LIMIT' }, { status: 409 })
}

function isV3LimitedPackage(server: string, packageId: string) {
  return server === 'v3' && (packageId === 'v3-starter-50' || packageId === 'v3-progression-200')
}

function v3LimitResponse(message = 'This PlayCrows V3 package can be purchased once per account and is already purchased or awaiting payment review.') {
  return Response.json({ success: false, error: message, code: 'V3_PACKAGE_LIMIT' }, { status: 409 })
}

export default {
  fetch: withSupabase(
    { auth: 'publishable' },

    async (request, context) => {
      if (request.method !== 'POST') {
        return errorResponse('Method not allowed.', 405)
      }

      const receivedAt = Date.now()
      const contentType = request.headers.get('content-type') ?? ''

      if (!contentType.toLowerCase().includes('multipart/form-data')) {
        return errorResponse('The request must use multipart/form-data.')
      }

      let formData: FormData

      try {
        formData = await request.formData()
      } catch {
        return errorResponse('Unable to read the submitted form.')
      }

      const paymentMethod = getText(formData, 'paymentMethod').toLowerCase()
      // Preserve provider verification for players who finished paying in an older tab.
      if (Deno.env.get('PLAYCROWS_SHOP_MAINTENANCE') !== 'off' && paymentMethod !== 'paypal' && paymentMethod !== 'paddle') {
        return Response.json({
          success: false,
          error: 'The PlayCrows webshop is under maintenance. If you already paid, contact PlayCrows support.',
          code: 'SHOP_MAINTENANCE',
        }, { status: 503 })
      }

      const website = getText(formData, 'website')
      if (website) return errorResponse('Submission rejected.')

      const server = parseServer(getText(formData, 'server').toLowerCase())
      const playerId = getText(formData, 'playerId')
      const deviceId = getText(formData, 'deviceId').slice(0, 100)
      const forwardedIp = (request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0] || '').trim()
      const ipHash = forwardedIp ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(forwardedIp)))).map(b => b.toString(16).padStart(2, '0')).join('') : ''
      const username = getText(formData, 'username')
      const currency = getText(formData, 'currency').toUpperCase()
      const amountText = getText(formData, 'amount')
      const amountMode = getText(formData, 'amountMode').toLowerCase()
      const promoCode = getText(formData, 'promoCode').toUpperCase()
      const selectedPackageId = getText(formData, 'selectedPackageId')
      const submittedPackageTitle = getText(formData, 'selectedPackageTitle')
      let v3StarterGearSelection = server === 'v3' && selectedPackageId === 'v3-starter-50' &&
        getText(formData, 'v3StarterGearSelection') === 'true'
      const selectedPackageText = getText(formData, 'selectedPackageAmount')
      const packageQuantityText = getText(formData, 'packageQuantity')
      const additionalNotes = getText(formData, 'additionalNotes')
      const eventBonusSelectionsText = getText(formData, 'eventBonusSelections')
      const paypalOrderId = getText(formData, 'paypalOrderId')
      const paypalCaptureId = getText(formData, 'paypalCaptureId')
      const paypalPaymentStatus = getText(formData, 'paypalPaymentStatus').toUpperCase()
      const paddleCheckoutId = getText(formData, 'paddleCheckoutId')
      const paddleTransactionId = getText(formData, 'paddleTransactionId')
      const paddlePaymentStatus = getText(formData, 'paddlePaymentStatus').toUpperCase()
      const receipt = formData.get('receipt')

      if (!server) return errorResponse('Please select a valid PlayCrows server.')
      if (server === 'v3' && paymentMethod === 'paddle') {
        return errorResponse('Paddle is not available for PlayCrows V3.')
      }
      if (server === 'v3' && promoCode && promoCode !== V3_WELCOME_CODE) {
        return errorResponse('This redeem code is not available for PlayCrows V3.')
      }
      if (server !== 'v3' && promoCode === V3_WELCOME_CODE) {
        return errorResponse('V3WELCOME10 is available for PlayCrows V3 only.')
      }
      // Reject unsupported voucher/server/payment combinations before any
      // receipt storage, provider calls, or donation creation.
      if (promoCode === V1_VOUCHER_CODE) {
        const voucherError = getV1VoucherError(server, paymentMethod)
        if (voucherError) return errorResponse(voucherError)
      }
      // Preserve submission of provider-verified historical payments; new manual
      // V2 checkouts must use V1 after the merge. Verification still runs below.
      if (server === 'v2' && paymentMethod !== 'paypal' && paymentMethod !== 'paddle') {
        return errorResponse('V2 has merged into V1. Please refresh the shop and purchase through V1.', 410)
      }
      if (!playerId) return errorResponse('Player ID is required.')
      if (playerId.length > 100) return errorResponse('Player ID is too long.')
      if (!username) return errorResponse('Username is required.')
      if (username.length > 100) return errorResponse('Username is too long.')

      // Submission restrictions are checked before receipt upload or donation creation.
      const identifiers = [
        { type: 'player_id', value: playerId.trim().toLowerCase() },
        ...(ipHash ? [{ type: 'ip_hash', value: ipHash }] : []),
        ...(deviceId ? [{ type: 'device_id', value: deviceId }] : []),
      ]
      for (const identifier of identifiers) {
        const { data: activeBlock, error: blockError } = await context.supabaseAdmin
          .from('submission_blocks')
          .select('id, expires_at')
          .eq('identifier_type', identifier.type)
          .eq('identifier_value', identifier.value)
          .eq('active', true)
          .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
          .limit(1)
          .maybeSingle()
        if (blockError) {
          console.error('Submission block check failed:', blockError)
          return errorResponse('Unable to validate this submission right now. Please try again.', 500)
        }
        if (activeBlock) {
          return errorResponse('You are temporarily restricted from submitting payment receipts. Please contact PlayCrows support if you believe this is an error.', 403)
        }
      }

      if (!ALLOWED_CURRENCIES.has(currency)) {
        return errorResponse('Invalid currency.')
      }

      // A saved or previously deployed page may still quote the old peso rate.
      // Reject that quote before uploads or order creation rather than silently
      // recording a larger PHP amount than the player saw. PayPal settles in USD.
      if (currency === 'PHP' && paymentMethod !== 'paypal' &&
          Number(getText(formData, 'quotedCurrencyRate')) !== CURRENCY_RATES_FROM_USD.PHP) {
        return Response.json({
          error: 'The PHP rate changed to 1 USD = 65 PHP. Refresh the webshop and review the new payment amount. If you already paid, contact support before paying again.',
          code: 'CURRENCY_RATE_CHANGED',
        }, { status: 409 })
      }

      if (amountMode !== 'package') {
        return errorResponse('Invalid donation amount mode.')
      }

      if (isRetiredMonthlyPackage(selectedPackageId) && paymentMethod !== 'paypal' && paymentMethod !== 'paddle') {
        return Response.json({ error: 'This monthly package is no longer available. Please refresh the shop.', code: 'PACKAGE_RETIRED' }, { status: 410 })
      }
      const selectedPackage = GIFT_PACKAGES_BY_SERVER[server][selectedPackageId]
      if (!Object.hasOwn(GIFT_PACKAGES_BY_SERVER[server], selectedPackageId)) {
        return errorResponse('Invalid gift package.')
      }

      const packageQuantity = Number(packageQuantityText)
      if (
        !Number.isInteger(packageQuantity) ||
        packageQuantity < 1 ||
        packageQuantity > MAX_PACKAGE_QUANTITY
      ) {
        return errorResponse('Invalid package quantity.')
      }
      if (isV3LimitedPackage(server, selectedPackageId) && packageQuantity !== 1) {
        return v3LimitResponse('This PlayCrows V3 package is limited to quantity 1 and one purchase per account.')
      }
      // Already captured historical PayPal orders are validated with provider time
      // below; the database permits their original quantities during recovery.
      if (server === 'v1' && selectedPackageId.startsWith('boosting-') && packageQuantity !== 1 && paymentMethod !== 'paypal') {
        return boostingLimitResponse('Each V1 Boosting package is limited to quantity 1 and one purchase per account.')
      }

      if (additionalNotes.length > MAX_ADDITIONAL_NOTES_LENGTH) {
        return errorResponse(
          `Additional notes must be ${MAX_ADDITIONAL_NOTES_LENGTH} characters or fewer.`
        )
      }

      const submittedAmount = Number(amountText)
      if (!Number.isFinite(submittedAmount) || submittedAmount <= 0) {
        return errorResponse('Invalid donation amount.')
      }

      const submittedPackageAmount = Number(selectedPackageText)
      if (
        !Number.isFinite(submittedPackageAmount) ||
        Math.abs(submittedPackageAmount - selectedPackage.amount) > 0.001
      ) {
        return errorResponse('The selected gift package price is invalid.')
      }

      if (
        submittedPackageTitle &&
        submittedPackageTitle !== selectedPackage.title &&
        submittedPackageTitle !== selectedPackage.previousTitle
      ) {
        return errorResponse('The selected gift package title is invalid.')
      }

      const expectedAmountUsd = roundMoney(
        selectedPackage.amount * packageQuantity
      )

      const submittedEventBonusSelections = parseEventBonusSelectionCounts(eventBonusSelectionsText)
      if (!submittedEventBonusSelections) {
        return errorResponse('The selected event bonus rewards are invalid.')
      }

      const eventBonusEntitlement = server === 'v3' ? 0 : Math.floor(expectedAmountUsd / 100)
      const eventBonusSelectionTotal = Object.values(submittedEventBonusSelections)
        .reduce((total, quantity) => total + quantity, 0)
      const maxEventNumber = server === 'v1' ? 7 : server === 'v2' ? 6 : 0

      if (eventBonusSelectionTotal !== eventBonusEntitlement) {
        return errorResponse(
          eventBonusEntitlement > 0
            ? `This purchase requires exactly ${eventBonusEntitlement} event bonus reward selection${eventBonusEntitlement === 1 ? '' : 's'}.`
            : 'This purchase is not eligible for an event bonus reward selection.'
        )
      }

      for (const eventNumber of Object.keys(submittedEventBonusSelections)) {
        const numericEvent = Number(eventNumber)
        if (!Number.isInteger(numericEvent) || numericEvent < 1 || numericEvent > maxEventNumber) {
          return errorResponse(`EVENT${eventNumber} is not a valid ${server.toUpperCase()} donation bonus option.`)
        }
      }

      let eventBonusSelections: DonationEventBonusSelection[] = []

      if (eventBonusEntitlement > 0) {
        const { data: eventRows, error: eventRowsError } = await context.supabaseAdmin
          .from('events')
          .select('event_number, title, rewards, updated_at, created_at')
          .eq('server', server)
          .order('updated_at', { ascending: false })
          .order('created_at', { ascending: false })

        if (eventRowsError) {
          console.error('Event bonus catalog validation error:', eventRowsError)
          return errorResponse('Unable to validate the event bonus rewards right now. Please try again.', 500)
        }

        const catalog = new Map<string, { title: string; rewards: string[] }>()
        for (const row of eventRows ?? []) {
          const eventNumber = normalizeEventNumber(row.event_number)
          if (!eventNumber || catalog.has(eventNumber)) continue
          const numericEvent = Number(eventNumber)
          if (numericEvent < 1 || numericEvent > maxEventNumber) continue
          catalog.set(eventNumber, {
            title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : `EVENT${eventNumber}`,
            rewards: Array.isArray(row.rewards)
              ? row.rewards.filter((reward: unknown): reward is string => typeof reward === 'string' && reward.trim().length > 0)
              : [],
          })
        }

        eventBonusSelections = Object.entries(submittedEventBonusSelections)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([eventNumber, quantity]) => {
            const event = catalog.get(eventNumber)
            if (!event) return null
            return {
              eventNumber,
              title: event.title,
              quantity,
              rewards: event.rewards,
            }
          })
          .filter((selection): selection is DonationEventBonusSelection => selection !== null)

        if (eventBonusSelections.length !== Object.keys(submittedEventBonusSelections).length) {
          return errorResponse('One or more selected event bonus rewards are no longer available. Please review your selections and submit again.')
        }
      }

      if (Math.abs(submittedAmount - expectedAmountUsd) > 0.001) {
        return errorResponse(
          'The submitted amount does not match the selected package and quantity.'
        )
      }

      const currencyRate = CURRENCY_RATES_FROM_USD[currency]
      let finalAmount = roundMoney(expectedAmountUsd * currencyRate)
      let expectedPayPalAmountUsd = expectedAmountUsd
      let appliedPromoCode: string | null = null
      let discountPercent = 0

      if (promoCode === V3_WELCOME_CODE) {
        // Confirmed PayPal payments resolve their price from the provider below.
        if (paymentMethod !== 'paypal') {
          if (!isV3WelcomeActive(receivedAt)) {
            return Response.json({
              success: false,
              code: 'V3_WELCOME_PRICE_CHANGED',
              error: 'V3WELCOME10 is outside its promotion window. If you already paid, contact support with your receipt. Otherwise, remove the code and review the regular price before paying.',
            }, { status: 409 })
          }
          discountPercent = V3_WELCOME_PERCENT
          appliedPromoCode = V3_WELCOME_CODE
          finalAmount = roundMoney(expectedAmountUsd * currencyRate * (100 - discountPercent) / 100)
        }
      } else if (promoCode === V1_VOUCHER_CODE) {
        // Recheck after catalog validation in case the deadline passed while
        // this request was waiting. Package credit remains at full list price.
        const voucherError = getV1VoucherError(server, paymentMethod)
        if (voucherError) return errorResponse(voucherError)
        finalAmount = roundMoney(expectedAmountUsd * currencyRate * (1 - V1_VOUCHER_DISCOUNT_PERCENT / 100))
        appliedPromoCode = V1_VOUCHER_CODE
        discountPercent = V1_VOUCHER_DISCOUNT_PERCENT
      } else if (promoCode) {
        if (promoCode !== EARLY_PROMO_CODE) {
          return errorResponse('Invalid redeem code.')
        }

        // Manual-payment submissions must arrive before the deadline. PayPal is
        // allowed to finish the form afterward only when the verified capture
        // itself was completed before the deadline (checked below).
        if (Date.now() >= EARLY_PROMO_END_TIMESTAMP && paymentMethod !== 'paypal') {
          return errorResponse('The WEEKEND10 promotion has expired.')
        }

        finalAmount = roundMoney(
          expectedAmountUsd *
            currencyRate *
            (1 - EARLY_PROMO_DISCOUNT_PERCENT / 100)
        )
        expectedPayPalAmountUsd = roundMoney(
          expectedAmountUsd *
            (1 - EARLY_PROMO_DISCOUNT_PERCENT / 100)
        )
        appliedPromoCode = EARLY_PROMO_CODE
        discountPercent = EARLY_PROMO_DISCOUNT_PERCENT
      }

      if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
        return errorResponse('Invalid payment method.')
      }

      let paypalPayerEmail: string | null = null
      let paypalVerifiedAt: string | null = null
      let paddleVerifiedAt: string | null = null

      if (paymentMethod === 'paddle') {
        if (!paddleCheckoutId || !paddleTransactionId) {
          return errorResponse('Complete the Paddle payment before submitting.')
        }

        const { data: verifiedPaddlePayment, error: verifiedPaddleError } =
          await context.supabaseAdmin
            .from('paddle_transactions')
            .select('transaction_id, paddle_status, custom_data, occurred_at')
            .eq('transaction_id', paddleTransactionId)
            .maybeSingle()

        if (verifiedPaddleError) {
          console.error('Paddle server verification error:', verifiedPaddleError)
          return errorResponse('Unable to verify the Paddle payment.', 500)
        }

        if (!verifiedPaddlePayment || verifiedPaddlePayment.paddle_status !== 'completed') {
          return errorResponse('Paddle is still verifying this payment. Please wait a few seconds and submit again.')
        }

        const paddleCustomData =
          verifiedPaddlePayment.custom_data &&
          typeof verifiedPaddlePayment.custom_data === 'object'
            ? verifiedPaddlePayment.custom_data as Record<string, unknown>
            : {}

        if (
          paddleCustomData.game !== 'playcrows' ||
          (paddleCustomData.server != null && paddleCustomData.server !== server) ||
          paddleCustomData.package_id !== selectedPackageId ||
          paddleCustomData.player_id !== playerId ||
          paddleCustomData.username !== username
        ) {
          console.error('Paddle custom data mismatch:', {
            transactionId: paddleTransactionId,
            paddleCustomData,
            submitted: { playerId, username, selectedPackageId },
          })
          return errorResponse('The Paddle payment details do not match this submission.')
        }

        const { data: existingPaddlePayment, error: existingPaddleError } =
          await context.supabaseAdmin
            .from('donations')
            .select('id')
            .eq('paddle_transaction_id', paddleTransactionId)
            .maybeSingle()

        if (existingPaddleError) {
          console.error('Paddle duplicate check error:', existingPaddleError)
          return errorResponse('Unable to validate the Paddle payment reference.', 500)
        }

        if (existingPaddlePayment) {
          return errorResponse('This Paddle payment has already been used for a submission.')
        }

        paddleVerifiedAt = verifiedPaddlePayment.occurred_at || new Date().toISOString()
      }

      if (paymentMethod === 'paypal') {
        if (!paypalOrderId || !paypalCaptureId || paypalPaymentStatus !== 'COMPLETED') {
          return errorResponse('Complete the PayPal payment before submitting.')
        }

        const { data: existingPayPalPayment, error: existingPayPalError } =
          await context.supabaseAdmin
            .from('donations')
            .select('id')
            .eq('paypal_capture_id', paypalCaptureId)
            .maybeSingle()

        if (existingPayPalError) {
          console.error('PayPal duplicate check error:', existingPayPalError)
          return errorResponse('Unable to validate the PayPal payment.', 500)
        }

        if (existingPayPalPayment) {
          return errorResponse('This PayPal payment has already been used for a submission.')
        }

        try {
          const verification = await verifyPayPalOrder({
            server,
            orderId: paypalOrderId,
            captureId: paypalCaptureId,
            playerId,
            username,
            expectedAmountUsd: expectedPayPalAmountUsd,
            promoCode: appliedPromoCode,
            selectedPackageId,
            selectedPackageTitle: selectedPackage.title,
            packageQuantity,
          })
          paypalPayerEmail = verification.payerEmail
          paypalVerifiedAt = verification.verifiedAt
          if (server === 'v3') {
            expectedPayPalAmountUsd = verification.paidAmount
            discountPercent = verification.welcomeDiscount
            v3StarterGearSelection = verification.v3StarterGearSelection
            appliedPromoCode = discountPercent > 0 ? V3_WELCOME_CODE : null
          }
        } catch (error) {
          console.error('PayPal payment verification failed:', error)
          return errorResponse(
            error instanceof Error ? error.message : 'Unable to verify the PayPal payment.'
          )
        }
      }

      // Friendly manual-payment check before upload; the transaction trigger is
      // authoritative and serializes simultaneous submissions with PayPal holds.
      if (server === 'v1' && selectedPackageId.startsWith('boosting-') && paymentMethod !== 'paypal') {
        const { data: eligible, error: eligibilityError } = await context.supabaseAdmin.rpc('check_v1_boosting_eligibility', {
          p_player_id: playerId, p_package_id: selectedPackageId,
        })
        if (eligibilityError) return errorResponse('Unable to check purchase eligibility. Please try again.', 503)
        if (eligible !== true) return boostingLimitResponse()
      }

      if (isV3LimitedPackage(server, selectedPackageId) && paymentMethod !== 'paypal') {
        const { data: eligible, error } = await context.supabaseAdmin.rpc('check_v3_shop_package_eligibility', {
          p_player_id: playerId, p_package_id: selectedPackageId, p_paypal_order_id: null,
        })
        if (error) return errorResponse('Unable to check purchase eligibility. Please try again.', 503)
        if (eligible !== true) return v3LimitResponse()
      }

      const receiptFile = receipt instanceof File ? receipt : null
      if (paymentMethod !== 'paddle' && paymentMethod !== 'paypal' && !receiptFile) {
        return errorResponse('A payment receipt is required.')
      }

      let extension: string | null = null
      let receiptPath: string | null = null

      if (receiptFile) {
        if (receiptFile.size <= 0) return errorResponse('The uploaded receipt is empty.')
        if (receiptFile.size > MAX_RECEIPT_SIZE) return errorResponse('The receipt must not exceed 5 MB.')
        if (!ALLOWED_RECEIPT_TYPES.has(receiptFile.type)) {
          return errorResponse('Only JPG, PNG, WEBP, and PDF receipts are allowed.')
        }

        extension = FILE_EXTENSIONS[receiptFile.type]
        const today = new Date().toISOString().slice(0, 10)
        receiptPath = `${server}/${today}/${crypto.randomUUID()}.${extension}`

        const { error: uploadError } = await context.supabaseAdmin.storage
          .from('payment-receipts')
          .upload(receiptPath, receiptFile, { contentType: receiptFile.type, cacheControl: '3600', upsert: false })

        if (uploadError) {
          console.error('Receipt upload error:', uploadError)
          return errorResponse('Unable to upload the receipt.', 500)
        }
      }

      // Bind manual credit to the actual server submission time, including boundary crossings
      // during receipt upload. Provider payments retain their original verified capture time.
      const submissionTime = Date.now()
      if (appliedPromoCode === V1_VOUCHER_CODE) {
        const voucherError = getV1VoucherError(server, paymentMethod, submissionTime)
        if (voucherError) {
          if (receiptPath) await context.supabaseAdmin.storage.from('payment-receipts').remove([receiptPath])
          return errorResponse(voucherError)
        }
      }
      const creditTime = paymentMethod === 'paypal' ? Date.parse(paypalVerifiedAt ?? '')
        : paymentMethod === 'paddle' ? Date.parse(paddleVerifiedAt ?? '') : submissionTime
      const recordedCurrency = paymentMethod === 'paypal' ? 'USD' : currency
      const recordedAmount = paymentMethod === 'paypal' ? expectedPayPalAmountUsd : finalAmount

      const { data: donation, error: insertError } = await context.supabaseAdmin
        .from('donations')
        .insert({
          server,
          created_at: new Date(submissionTime).toISOString(),
          player_id: playerId,
          username,
          currency: recordedCurrency,
          amount: recordedAmount,
          selected_package_amount: selectedPackage.amount,
          selected_package_id: selectedPackageId,
          selected_package_title: selectedPackage.title,
          v3_starter_gear_selection: v3StarterGearSelection,
          package_quantity: packageQuantity,
          cumulative_credit_usd: getCumulativeCreditUsd(server, selectedPackageId, selectedPackage.amount, packageQuantity, creditTime),
          boosting_bonus_rewards: getBoostingBonusRewards(selectedPackageId, packageQuantity),
          additional_notes: additionalNotes || null,
          event_bonus_selections: eventBonusSelections.map(selection => ({
            event_number: selection.eventNumber,
            title: selection.title,
            quantity: selection.quantity,
            rewards: selection.rewards,
          })),
          event_bonus_selection_count: eventBonusEntitlement,
          payment_method: paymentMethod,
          paddle_checkout_id: paymentMethod === 'paddle' ? paddleCheckoutId : null,
          paddle_transaction_id: paymentMethod === 'paddle' ? paddleTransactionId : null,
          paddle_payment_status: paymentMethod === 'paddle' ? 'COMPLETED' : null,
          paypal_order_id: paymentMethod === 'paypal' ? paypalOrderId : null,
          paypal_capture_id: paymentMethod === 'paypal' ? paypalCaptureId : null,
          paypal_payment_status: paymentMethod === 'paypal' ? 'COMPLETED' : null,
          paypal_payer_email: paymentMethod === 'paypal' ? paypalPayerEmail : null,
          paypal_transaction_id: paymentMethod === 'paypal' ? paypalCaptureId : null,
          payment_verified_at: paymentMethod === 'paypal' ? paypalVerifiedAt : paymentMethod === 'paddle' ? paddleVerifiedAt : null,
          receipt_path: receiptPath,
          receipt_original_name: receiptFile
            ? receiptFile.name.replace(/[^\w.\- ]/g, '').slice(0, 255) || `receipt.${extension}`
            : null,
          receipt_mime_type: receiptFile?.type ?? null,
          receipt_size_bytes: receiptFile?.size ?? null,
          promo_code: appliedPromoCode,
          discount_percent: discountPercent,
          status: 'pending',
          submission_ip_hash: ipHash || null,
          submission_device_id: deviceId || null,
        })
        .select(`
          id,
          reference_code,
          created_at,
          status,
          cumulative_credit_usd,
          boosting_bonus_rewards,
          event_bonus_name,
          event_bonus_eligible,
          october_bonus_name,
          october_bonus_eligible,
          october_verified_total_usd,
          december_bonus_name,
          december_bonus_eligible,
          december_verified_total_usd,
          december_bonus_reserved_at
        `)
        .single()

      if (insertError) {
        console.error('Donation insert error:', insertError)

        if (receiptPath) {
          await context.supabaseAdmin.storage.from('payment-receipts').remove([receiptPath])
        }

        if (insertError.message?.includes('V1_BOOSTING_LIMIT')) return boostingLimitResponse()
        if (insertError.message?.includes('V3_PACKAGE_LIMIT')) {
          return paymentMethod === 'paypal'
            ? v3LimitResponse('This PayPal payment needs support reconciliation. Do not pay again.')
            : v3LimitResponse()
        }

        return errorResponse('Unable to save the donation submission.', 500)
      }


      const discordWebhookUrl =
        Deno.env.get(`DISCORD_DONATION_WEBHOOK_URL_${server.toUpperCase()}`) ||
        Deno.env.get('DISCORD_DONATION_WEBHOOK_URL')

      const adminDashboardUrl =
        Deno.env.get('ADMIN_DASHBOARD_URL') ||
        DEFAULT_ADMIN_DASHBOARD_URL

      if (discordWebhookUrl) {
        try {
          const discordMessageId = await sendDiscordDonationNotification({
            webhookUrl: discordWebhookUrl,
            adminDashboardUrl,
            donation: {
              referenceCode: donation.reference_code,
              createdAt: donation.created_at,
              eventBonusName: donation.event_bonus_name ?? null,
              eventBonusEligible: donation.event_bonus_eligible ?? null,
              octoberBonusName: donation.october_bonus_name ?? null,
              octoberBonusEligible: donation.october_bonus_eligible ?? null,
              octoberVerifiedTotalUsd: donation.october_verified_total_usd ?? null,
              decemberBonusEligible: donation.december_bonus_eligible ?? null,
              decemberVerifiedTotalUsd: donation.december_verified_total_usd ?? null,
              cumulativeCreditUsd: donation.cumulative_credit_usd ?? null,
            },
            server,
            playerId,
            username,
            currency: recordedCurrency,
            finalAmount: recordedAmount,
            selectedPackageId,
            selectedPackageTitle: selectedPackage.title,
            selectedPackageAmount: selectedPackage.amount,
            packageQuantity,
            paymentMethod,
            additionalNotes,
            eventBonusSelections,
            receipt: receiptFile,
            receiptExtension: extension,
          })

          const { error: discordMessageIdError } = await context.supabaseAdmin
            .from('donations')
            .update({
              discord_message_id: discordMessageId,
            })
            .eq('id', donation.id)

          if (discordMessageIdError) {
            console.error(
              'Unable to save Discord message ID:',
              discordMessageIdError
            )
          }
        } catch (discordError) {
          /*
           * Discord notifications are intentionally non-blocking.
           * The donation has already been safely stored, so a Discord
           * outage must never make the player's submission fail.
           */
          console.error(
            'Discord donation notification error:',
            discordError
          )
        }
      } else {
        console.warn(
          'DISCORD_DONATION_WEBHOOK_URL is not configured; skipping Discord notification.'
        )
      }

      return Response.json(
        {
          success: true,
          message: 'Donation submitted successfully.',
          donation: {
            id: donation.id,
            referenceCode: donation.reference_code,
            createdAt: donation.created_at,
            status: donation.status,
          },
        },
        { status: 201 }
      )
    }
  ),
}
