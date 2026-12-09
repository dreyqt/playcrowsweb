import type { PlayCrowsServer } from '../server'

export type DonationStatus = 'pending' | 'approved' | 'rejected'

export interface DonationEventBonusSelection {
  event_number: string
  title: string
  quantity: number
  rewards: string[]
}

export interface DonationRecord {
  id: string
  server: PlayCrowsServer
  reference_code: string
  created_at: string
  player_id: string
  username: string
  currency: 'USD' | 'PHP' | 'GBP'
  amount: number | string
  promo_code: string | null
  discount_percent: number | string | null
  selected_package_amount: number | string | null
  selected_package_id: string | null
  selected_package_title: string | null
  v3_starter_gear_selection?: boolean
  package_quantity: number | null
  cumulative_credit_usd: number | string | null
  boosting_bonus_rewards: Array<{ name: string; quantity: number }> | null
  additional_notes: string | null
  event_bonus_selections: DonationEventBonusSelection[] | null
  event_bonus_selection_count: number | null
  payment_method: 'paypal' | 'paddle' | 'gcash' | 'wise' | 'bybit'
  receipt_path: string | null
  receipt_original_name: string | null
  receipt_mime_type: string | null
  receipt_size_bytes: number | null
  status: DonationStatus
  admin_notes: string | null
  paypal_order_id: string | null
  paypal_capture_id: string | null
  paypal_transaction_id: string | null
  paypal_payer_email: string | null
  paddle_transaction_id: string | null
  payment_verified_at: string | null
  fulfillment_status: 'not_delivered' | 'delivered'
  fulfilled_at: string | null
  fulfillment_notes: string | null
  delivered_to: string | null
  items_delivered: string | null
  backend_ledger_timestamp: string | null
  fulfillment_evidence_path: string | null
  fulfillment_evidence_name: string | null
  fulfillment_evidence_mime_type: string | null
  fulfillment_evidence_size_bytes: number | null
  fulfilled_by: string | null
  event_bonus_key: string | null
  event_bonus_name: string | null
  event_bonus_eligible: boolean | null
  event_bonus_reserved_at: string | null
  october_bonus_name: string | null
  october_bonus_eligible: boolean | null
  october_verified_total_usd: number | string | null
  october_bonus_reserved_at: string | null
  december_bonus_name: string | null
  december_bonus_eligible: boolean | null
  december_verified_total_usd: number | string | null
  december_bonus_reserved_at: string | null
  december_bonus_delivered_at: string | null
  submission_ip_hash: string | null
  submission_device_id: string | null
}
