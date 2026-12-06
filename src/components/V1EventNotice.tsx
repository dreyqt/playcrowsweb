import type { PlayCrowsServer } from '../server'
import { useI18n } from '../i18n'
import {
  EARLY_PROMO_CODE, EARLY_PROMO_START_ISO, EARLY_PROMO_END_ISO,
  EARLY_PROMO_START_DISPLAY, EARLY_PROMO_END_DISPLAY,
  getEventCumulativeValue, useV1EventPhase,
} from '../promo'

export function V1EventNotice({ server, compact = false }: { server: PlayCrowsServer; compact?: boolean }) {
  const { t } = useI18n()
  const phase = useV1EventPhase(server)
  if (phase === 'ended') return null
  return (
    <aside data-testid="v1-event-notice" aria-label={t('promoBannerTitle')} className="rounded-xl border border-[#c9aa68]/50 bg-[#c9aa68]/10 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#e7c36a]">{t(phase === 'upcoming' ? 'promoUpcoming' : 'promoLive')}</p>
          <h3 className="mt-1 text-xl font-black text-[#f2eee6] sm:text-2xl">{t('promoBannerHeading')}</h3>
          <p className="mt-3 text-xs leading-6 text-[#ddd6c9]">{t('promoStartsAt')}: <time dateTime={EARLY_PROMO_START_ISO}>{EARLY_PROMO_START_DISPLAY}</time><br />
            {t('promoEndsAt')}: <time dateTime={EARLY_PROMO_END_ISO}>{EARLY_PROMO_END_DISPLAY}</time></p>
        </div>
        <div className="rounded-lg border border-[#c9aa68]/40 bg-black/20 px-4 py-3 text-center">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#b9b3a8]">{t('redeemCode')}</p>
          <p className="mt-1 font-mono text-lg font-black tracking-wider text-[#e7c36a]">{EARLY_PROMO_CODE}</p>
        </div>
      </div>
      <p className="mt-3 text-sm font-semibold leading-6 text-[#f1d487]">{t('promoCumulativeRule')}</p>
      <p className="mt-2 text-xs leading-5 text-[#ddd6c9]">{t('promoPaymentMethods')}</p>
      {!compact && <>
        <p className="mt-2 text-xs leading-5 text-[#ddd6c9]">{t('promoCumulativeBasis')}</p>
        <p className="mt-2 text-xs leading-5 text-[#aaa49a]">{t('promoSeparateRewards')}</p>
      </>}
    </aside>
  )
}

export function V1CumulativeEstimate({ server, amount, quantity = 1 }: { server: PlayCrowsServer; amount: number | null; quantity?: number }) {
  const { t } = useI18n()
  const phase = useV1EventPhase(server)
  if (phase !== 'active' || amount === null) return null
  return (
    <aside data-testid="v1-cumulative-estimate" className="rounded-xl border border-[#c9aa68]/35 bg-[#c9aa68]/5 p-4">
      <p className="text-xs text-[#b9b3a8]">{t('promoCumulativeEstimate')}</p>
      <p className="mt-1 text-xl font-bold text-[#f1d487]">${getEventCumulativeValue(server, amount, quantity).toLocaleString('en-US')} <span className="text-sm">USD · 4×</span></p>
      <p className="mt-2 text-xs leading-5 text-[#b9b3a8]">{t('promoCumulativeTiming')}</p>
      <p className="mt-2 text-xs leading-5 text-[#aaa49a]">{t('promoSeparateRewards')}</p>
    </aside>
  )
}
