import { useEffect, useRef, useState } from 'react'
import type { FormData } from './types'
import {
  StepProgress,
  StepAmount,
  StepPlayerInfo,
  StepPayment,
  StepReceipt,
  StepBonus,
  StepComplete,
} from './components/steps'
import { GiftPackages } from './components/GiftPackages'
import { CumulativeRewards } from './components/CumulativeRewards'
import { V1EventNotice } from './components/V1EventNotice'
import { MountPreorder } from './components/MountPreorder'
import { MountPreorderPromo } from './components/MountPreorderPromo'
import { useMountPreorderCampaign } from './lib/useMountPreorderCampaign'
import { submitDonation } from './lib/submitDonation'
import {
  EARLY_PROMO_CODE,
  isEarlyPromoActive,
  isPackageEligibleForPromo,
  isPromoPaymentEligible,
  normalizePromoCode,
  type PromoApplyResult,
} from './promo'
import CrowLogo from './assets/playcrows-icon.jpg'
import { findGiftPackage } from './giftPackageData'
import { I18nProvider, useI18n } from './i18n'
import { LanguageSelector } from './components/LanguageSelector'
import { ServerSelection } from './components/ServerSelection'
import { getV3WelcomeDiscount, V3_WELCOME_CODE, V3_WELCOME_PERCENT } from './v3Welcome'
import { PLAYCROWS_SERVERS, PUBLIC_SHOP_SERVERS, V1_SHOP_PATH, V3_SHOP_PATH, type PublicShopServer } from './server'
import { getEventBonusEntitlement, isEventBonusSelectionValid, type EventBonusOption } from './eventBonus'
import { useBonusI18n } from './bonusI18n'

type InformationTab = 'packages' | 'support' | 'cumulative' | 'mounts'

const INITIAL: FormData = {
  currency: 'USD',
  amount: '',
  packageQuantity: '1',
  playerId: '',
  username: '',
  paymentMethod: null,
  receiptFile: null,
  receiptPreview: null,
  additionalNotes: '',
  eventBonusSelections: {},
  paypalOrderId: null,
  paypalCaptureId: null,
  paypalPaymentStatus: null,
}

function PublicApp({ selectedServer }: { selectedServer: PublicShopServer }) {
  const { t } = useI18n()
  const { t: bonusText } = useBonusI18n()
  const hasEventBonuses = selectedServer === 'v1'
  const { campaign: mountCampaign, error: mountCampaignError } = useMountPreorderCampaign(hasEventBonuses)
  const [step, setStep] = useState(1)
  const [submitted, setSubmitted] = useState(false)
  const [submissionReference, setSubmissionReference] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [appliedPromoCode, setAppliedPromoCode] =
    useState<string | null>(null)
  const [activeTab, setActiveTab] =
    useState<InformationTab>('packages')
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>(INITIAL)
  const [eventBonusOptions, setEventBonusOptions] = useState<EventBonusOption[]>([])
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [step, selectedServer, submitted])

  const update = (partial: Partial<FormData>) => {
    /*
     * Changing the amount or quantity invalidates an already-applied
     * promo code. The player can apply the code again after finishing
     * their new selection.
     */
    if (
      'amount' in partial ||
      'packageQuantity' in partial ||
      (partial.paymentMethod === 'paypal' && selectedServer !== 'v3')
    ) {
      setAppliedPromoCode(null)
    }

    const resetsEventBonusSelections =
      'amount' in partial || 'packageQuantity' in partial

    setForm(current => ({
      ...current,
      ...partial,
      ...(resetsEventBonusSelections ? { eventBonusSelections: {} } : {}),
    }))
  }

  const next = () => {
    if (step === 1 && selectedPackageId === null) {
      setActiveTab('packages')
      return
    }

    setSubmitError('')
    setActiveTab('support')
    setStep(current => {
      if (current === 3 && form.paymentMethod === 'paypal') return hasEventBonuses ? 5 : 6
      if (current === 4 && !hasEventBonuses) return 6
      return Math.min(6, current + 1)
    })
  }

  const back = () => {
    setSubmitError('')
    setActiveTab('support')
    setStep(current => {
      if (current === 6 && !hasEventBonuses) return form.paymentMethod === 'paypal' ? 3 : 4
      if (current === 5 && form.paymentMethod === 'paypal') return 3
      return Math.max(1, current - 1)
    })
  }

  const reset = () => {
    if (form.receiptPreview) {
      URL.revokeObjectURL(form.receiptPreview)
    }

    setForm(INITIAL)
    setEventBonusOptions([])
    setStep(1)
    setSubmitted(false)
    setSubmissionReference('')
    setSubmitError('')
    setAppliedPromoCode(null)
    setSelectedPackageId(null)
    setActiveTab('packages')
  }

  const selectGiftPackage = (packageId: string) => {
    if (!selectedServer) return
    const giftPackage = findGiftPackage(selectedServer, packageId)
    if (!giftPackage) return

    setAppliedPromoCode(null)
    setSelectedPackageId(packageId)

    update({
      currency: 'USD',
      amount: String(giftPackage.amount),
      packageQuantity: '1',
    })

    setActiveTab('support')
  }

  const changeGiftPackage = () => {
    setAppliedPromoCode(null)
    setSelectedPackageId(null)

    update({
      amount: '',
      packageQuantity: '1',
    })

    setActiveTab('packages')
  }

  const applyPromoCode = (code: string): PromoApplyResult => {
    const normalizedCode = normalizePromoCode(code)

    if (selectedServer === 'v3') {
      if (normalizedCode !== V3_WELCOME_CODE) return { success: false, message: t('invalidRedeem') }
      if (!getV3WelcomeDiscount(selectedServer)) return { success: false, message: t('v3WelcomeExpired') }
      if (!selectedPackage) return { success: false, message: t('promoNotEligible') }
      setAppliedPromoCode(V3_WELCOME_CODE)
      return { success: true, message: t('v3WelcomeOffer') }
    }

    if (!selectedServer || !isEarlyPromoActive(selectedServer)) {
      setAppliedPromoCode(null)

      return {
        success: false,
        message:
          t('promoEnded'),
      }
    }

    if (normalizedCode !== EARLY_PROMO_CODE) {
      setAppliedPromoCode(null)

      return {
        success: false,
        message: t('invalidRedeem'),
      }
    }

    if (!isPromoPaymentEligible(form.paymentMethod)) {
      setAppliedPromoCode(null)
      return { success: false, message: t('promoPayPalExcluded') }
    }

    if (
      !isPackageEligibleForPromo(
        selectedServer!,
        form,
        selectedPackage?.amount ?? null
      )
    ) {
      setAppliedPromoCode(null)

      return {
        success: false,
        message:
          t('promoNotEligible'),
      }
    }

    setAppliedPromoCode(EARLY_PROMO_CODE)

    return {
      success: true,
      message:
        t('promoApplied'),
    }
  }

  const removePromoCode = () => {
    setAppliedPromoCode(null)
  }

  const submitForm = async () => {
    if (isSubmitting || step !== 6 || !selectedServer) return

    if (!isEventBonusSelectionValid(
      selectedServer,
      getEventBonusEntitlement(selectedPackage?.amount ?? null, form.packageQuantity, selectedServer),
      form.eventBonusSelections,
      eventBonusOptions
    )) {
      setSubmitError(bonusText('selectionInvalid'))
      return
    }

    const capturedV3Payment = selectedServer === 'v3' && form.paymentMethod === 'paypal' &&
      form.paypalPaymentStatus === 'COMPLETED'
    const orderCode = capturedV3Payment
      ? (form.paypalDiscountPercent === V3_WELCOME_PERCENT ? V3_WELCOME_CODE : null)
      : appliedPromoCode
    const discountActive = selectedServer === 'v3' ? getV3WelcomeDiscount(selectedServer) > 0 : isEarlyPromoActive(selectedServer)
    if (orderCode && !discountActive && !capturedV3Payment) {
      setSubmitError(t(selectedServer === 'v3' ? 'v3WelcomeExpired' : 'promoExpiredReview'))
      return
    }

    if (orderCode && selectedServer === 'v1' && !isPromoPaymentEligible(form.paymentMethod)) {
      setSubmitError(t('promoPayPalExcluded'))
      return
    }

    setIsSubmitting(true)
    setSubmitError('')

    try {
      const result = await submitDonation({
        server: selectedServer!,
        data: form,
        selectedPackageAmount: selectedPackage?.amount ?? null,
        selectedPackageId,
        selectedPackageTitle: selectedPackage?.title ?? null,
        promoCode: orderCode,
      })

      setSubmissionReference(result.donation.referenceCode)
      setSubmitted(true)
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : t('unableSubmit')
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const selectedPackage = selectedServer ? findGiftPackage(selectedServer, selectedPackageId) : null
  const hasSelectedPackage = selectedPackage !== null

  const tabClass = (
    tab: InformationTab,
    disabled = false
  ) => {
    const base =
      'min-h-11 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors duration-200'

    if (disabled) {
      return `${base} cursor-not-allowed border border-transparent text-[#5d5b57] opacity-60`
    }

    if (activeTab === tab) {
      return `${base} border border-[#c9aa68] bg-[#c9aa68]/10 text-[#c9aa68]`
    }

    return `${base} border border-transparent text-[#8f8b84] hover:bg-[#181b21] hover:text-[#eee9df]`
  }

  return (
    <div className="min-h-screen bg-[#0a0b0d] text-[#eee9df]">
      <header className="sticky top-0 z-50 border-b border-[#171a20] bg-[#0a0b0d]">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={CrowLogo}
              alt="PlayCrows logo"
              className="h-10 w-10 rounded-full object-cover"
            />

            <div className="min-w-0">
              <div className="text-base font-bold leading-tight tracking-tight text-[#eee9df]">
                PLAYCROWS
              </div>

              <div className="truncate text-[10px] uppercase tracking-widest text-[#77746e]">
                {t('developmentTeam')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <a
              href={selectedServer === 'v3' ? '/events?server=v3' : '/events'}
              className="rounded-lg border border-[#c9aa68]/35 bg-[#c9aa68]/5 px-3 py-2 text-xs font-bold text-[#c9aa68] no-underline transition-colors hover:bg-[#c9aa68]/10"
            >
              {t('shopEvents')}
            </a>
            <a href="/" className="rounded-lg border border-[#3b414b] px-3 py-2 text-xs font-bold text-[#d9d5cc] no-underline hover:border-[#c9aa68]">{t('chooseShopServer')}</a>
            <LanguageSelector />
          </div>
        </div>
      </header>

      <main
        ref={mainRef}
        tabIndex={-1}
        className={`mx-auto px-4 py-10 transition-[max-width] duration-200 focus:outline-none ${
          step === 1 && (activeTab === 'mounts' || (activeTab === 'packages' && !hasSelectedPackage))
            ? 'max-w-5xl'
            : 'max-w-2xl'
        }`}
      >
        {(step === 1 && !hasSelectedPackage) || submitted ? (
          <nav aria-label={t('shopServer')} className="mx-auto mb-7 flex max-w-2xl gap-2">
            {PUBLIC_SHOP_SERVERS.map(server => (
              <a
                key={server}
                href={server === 'v3' ? V3_SHOP_PATH : V1_SHOP_PATH}
                aria-current={selectedServer === server ? 'page' : undefined}
                className={`flex-1 rounded-xl border px-3 py-3 text-center text-sm font-bold no-underline ${selectedServer === server ? 'border-[#c9aa68] bg-[#c9aa68]/10 text-[#f1d487]' : 'border-[#3b414b] text-[#d9d5cc] hover:bg-[#181b21]'}`}
              >
                {PLAYCROWS_SERVERS[server].name}
              </a>
            ))}
          </nav>
        ) : (
          <p className="mb-4 text-sm font-bold text-[#f1d487]">{PLAYCROWS_SERVERS[selectedServer].name}</p>
        )}

        {submitted ? (
          <section className="mx-auto flex max-w-xl flex-col items-center rounded-2xl border border-[#c9aa68]/35 bg-[#111318] px-6 py-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#c9aa68]/40 bg-[#c9aa68]/10 text-3xl text-[#c9aa68]">
              ✓
            </div>

            <h1 className="mt-5 text-2xl font-bold text-[#eee9df]">
              {t('donationSubmitted')}
            </h1>

            <p className="mt-3 max-w-md text-sm leading-6 text-[#8f8b84]">
              {t('donationSubmittedDesc')}
            </p>

            <div className="mt-6 w-full rounded-xl border border-[#c9aa68]/30 bg-[#c9aa68]/5 px-4 py-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#8f8b84]">
                {t('referenceCode')}
              </div>
              <div className="mt-2 break-all font-mono text-xl font-bold text-[#c9aa68]">
                {submissionReference}
              </div>
            </div>

            <button
              type="button"
              onClick={reset}
              className="mt-7 min-h-11 rounded-lg border border-[#c9aa68] bg-[#c9aa68] px-5 py-2 text-sm font-bold text-[#16120b] transition-colors hover:bg-[#e1c88d]"
            >
              {t('submitAnother')}
            </button>
          </section>
        ) : (
          <>
            <StepProgress current={step} paymentMethod={form.paymentMethod} hasEventBonuses={hasEventBonuses} />

            {step === 1 && (
              <>
                <nav
                  className={`mb-8 mt-8 grid grid-cols-2 gap-1 rounded-xl border border-[#292d34] bg-[#0f1115] p-1 ${hasEventBonuses ? 'sm:grid-cols-4' : ''}`}
                  aria-label="Support information"
                >
                  <button
                    type="button"
                    disabled={hasSelectedPackage}
                    className={tabClass(
                      'packages',
                      hasSelectedPackage
                    )}
                    onClick={() => {
                      if (!hasSelectedPackage) {
                        setActiveTab('packages')
                      }
                    }}
                    title={
                      hasSelectedPackage
                        ? t('changePackageHint')
                        : t('choosePackageHint')
                    }
                  >
                    {t('webShop')}
                    {hasSelectedPackage && (
                      <span className="ml-1 text-[10px]">
                        🔒
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!hasSelectedPackage}
                    className={tabClass(
                      'support',
                      !hasSelectedPackage
                    )}
                    onClick={() => {
                      if (hasSelectedPackage) {
                        setActiveTab('support')
                      }
                    }}
                    title={
                      hasSelectedPackage
                        ? t('chooseSupportHint')
                        : t('selectPackageFirst')
                    }
                  >
                    {t('supportAmount')}
                    {!hasSelectedPackage && (
                      <span className="ml-1 text-[10px]">
                        🔒
                      </span>
                    )}
                  </button>

                  {hasEventBonuses && (
                    <>
                      <button type="button" className={tabClass('cumulative')} onClick={() => setActiveTab('cumulative')}>
                        {t('cumulativeRewards')}
                      </button>
                      <button type="button" className={tabClass('mounts')} onClick={() => setActiveTab('mounts')}>
                        {t('mountPreorderTitle')}
                      </button>
                    </>
                  )}
                </nav>

                {activeTab === 'packages' &&
                  !hasSelectedPackage && (
                    <>
                    {hasEventBonuses && <MountPreorderPromo campaign={mountCampaign} error={mountCampaignError} onView={() => setActiveTab('mounts')} />}
                    <GiftPackages
                      server={selectedServer}
                      selectedPackageId={selectedPackageId}
                      onSelectPackage={selectGiftPackage}
                    />
                    </>
                  )}

                {hasEventBonuses && activeTab === 'mounts' && (
                  <>
                    {mountCampaignError && <p role="status" className="mb-4 text-sm text-[#d8b978]">{t('mountPreorderStatusUnavailable')}</p>}
                    <MountPreorder campaignActive={mountCampaign?.active ?? null} onBrowsePackages={() => setActiveTab(hasSelectedPackage ? 'support' : 'packages')} />
                  </>
                )}

                {activeTab === 'support' &&
                  hasSelectedPackage && (
                    <section>
                      <div className="mb-6 flex flex-col gap-4 rounded-xl border border-[#c9aa68]/30 bg-[#c9aa68]/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="mb-1 text-[10px] font-bold uppercase tracking-widest text-[#8f8b84]">
                            {t('initialPackage')}
                          </div>

                          <div className="text-xl font-bold text-[#c9aa68]">
                            {selectedPackage?.title} · ${selectedPackage?.amount.toLocaleString()}
                          </div>

                          <p className="mt-1 text-xs text-[#8f8b84]">
                            {t('packageSelectionDesc')}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={changeGiftPackage}
                          className="min-h-10 rounded-lg border border-[#c9aa68]/50 bg-[#c9aa68]/10 px-4 py-2 text-xs font-bold text-[#c9aa68] transition-colors hover:border-[#c9aa68] hover:bg-[#c9aa68]/20"
                        >
                          {t('changePackage')}
                        </button>
                      </div>

                      <StepAmount
                        server={selectedServer}
                        data={form}
                        packageAmount={selectedPackage?.amount ?? 0}
                        packageTitle={selectedPackage?.title ?? ''}
                        packageCategory={selectedPackage?.category}
                        packageId={selectedPackageId}
                        onUpdate={update}
                        onNext={next}
                      />
                      {hasEventBonuses && (
                        <div className="mt-6"><MountPreorderPromo campaign={mountCampaign} error={mountCampaignError} compact onView={() => setActiveTab('mounts')} /></div>
                      )}
                    </section>
                  )}

                {hasEventBonuses && activeTab === 'cumulative' && (
                  <div className="space-y-6"><V1EventNotice server={selectedServer} /><CumulativeRewards server={selectedServer} /></div>
                )}
              </>
            )}

            {step === 2 && (
              <StepPlayerInfo
                server={selectedServer}
                selectedPackageId={selectedPackageId}
                data={form}
                onUpdate={update}
                onNext={next}
                onBack={back}
              />
            )}

            {step === 3 && (
              <StepPayment
                server={selectedServer}
                data={form}
                selectedPackageAmount={selectedPackage?.amount ?? null}
                selectedPackageId={selectedPackageId}
                appliedPromoCode={appliedPromoCode}
                onApplyPromoCode={applyPromoCode}
                onRemovePromoCode={removePromoCode}
                onUpdate={update}
                onNext={next}
                onBack={back}
              />
            )}

            {step === 4 && form.paymentMethod !== 'paypal' && (
              <StepReceipt
                hasEventBonuses={hasEventBonuses}
                data={form}
                onUpdate={update}
                onNext={next}
                onBack={back}
              />
            )}

            {step === 5 && hasEventBonuses && (
              <StepBonus
                server={selectedServer}
                data={form}
                selectedPackageAmount={selectedPackage?.amount ?? null}
                onUpdate={update}
                onOptionsLoaded={setEventBonusOptions}
                onNext={next}
                onBack={back}
              />
            )}

            {step === 6 && (
              <StepComplete
                server={selectedServer}
                data={form}
                selectedPackageAmount={selectedPackage?.amount ?? null}
                selectedPackageTitle={selectedPackage?.title ?? null}
                selectedPackageCategory={selectedPackage?.category}
                promoCode={appliedPromoCode}
                eventBonusOptions={eventBonusOptions}
                onSubmit={submitForm}
                onBack={back}
                isSubmitting={isSubmitting}
                submitError={submitError}
              />
            )}
          </>
        )}
      </main>

      <footer className="mt-16 border-t border-[#171a20]">
        <div className="mx-auto max-w-2xl px-4 py-6 text-center text-xs text-[#77746e]">
          {t('voluntaryFooter')}
        </div>
      </footer>
    </div>
  )
}


export default function App() {
  const server = new URLSearchParams(window.location.search).get('server')
  return (
    <I18nProvider>
      {server === 'v1' || server === 'v3' ? <PublicApp selectedServer={server} /> : <ServerSelection />}
    </I18nProvider>
  )
}
